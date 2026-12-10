<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');

function respond(bool $success, $data = null, string $message = '', int $code = 200): never {
    http_response_code($code);
    echo json_encode(['success'=>$success, 'data'=>$data, 'message'=>$message], JSON_UNESCAPED_UNICODE);
    exit;
}
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = require __DIR__ . '/config.php';
    $dsn = "mysql:host={$c['host']};dbname={$c['database']};charset={$c['charset']}";
    $pdo = new PDO($dsn, $c['username'], $c['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ]);
    return $pdo;
}
function body(): array {
    $v = json_decode(file_get_contents('php://input'), true);
    return is_array($v) ? $v : [];
}
function activeRows(PDO $pdo): array {
    return $pdo->query("SELECT pr.record_id, pr.vehicle_id, pr.slot_id, pr.entry_time,
        v.vehicle_no, v.type AS vehicle_type, c.name AS customer_name, c.phone,
        ps.slot_number, COALESCE(r.rate_per_hour,50) AS rate_per_hour
        FROM parking_record pr
        JOIN vehicle v ON v.vehicle_id=pr.vehicle_id
        JOIN customer c ON c.customer_id=v.customer_id
        JOIN parking_slot ps ON ps.slot_id=pr.slot_id
        LEFT JOIN rate r ON r.vehicle_type=v.type
        WHERE pr.status='Parked' ORDER BY pr.entry_time DESC")->fetchAll();
}
try {
    $pdo = db();
    $action = $_GET['action'] ?? (body()['action'] ?? '');
    if ($action === 'dashboard') {
        $slots = $pdo->query("SELECT * FROM parking_slot ORDER BY slot_id")->fetchAll();
        $active = activeRows($pdo);
        $history = $pdo->query("SELECT v.vehicle_no,v.type AS vehicle_type,c.name AS customer_name,
            ps.slot_number,pr.entry_time,pr.exit_time,pr.status,p.amount
            FROM parking_record pr JOIN vehicle v ON v.vehicle_id=pr.vehicle_id
            JOIN customer c ON c.customer_id=v.customer_id
            JOIN parking_slot ps ON ps.slot_id=pr.slot_id
            LEFT JOIN payment p ON p.record_id=pr.record_id
            ORDER BY pr.record_id DESC LIMIT 300")->fetchAll();
        $recent = array_slice($active, 0, 6);
        $today = (float)$pdo->query("SELECT COALESCE(SUM(amount),0) FROM payment WHERE DATE(payment_time)=CURDATE()")->fetchColumn();
        $weekRows = $pdo->query("SELECT WEEKDAY(payment_time) AS day_no, SUM(amount) AS total
            FROM payment WHERE YEARWEEK(payment_time,1)=YEARWEEK(CURDATE(),1)
            GROUP BY WEEKDAY(payment_time)")->fetchAll();
        $weekly = array_fill(0,7,0);
        foreach ($weekRows as $w) $weekly[(int)$w['day_no']] = (float)$w['total'];
        respond(true, ['slots'=>$slots,'active'=>$active,'history'=>$history,'recent'=>$recent,
            'earned_today'=>$today,'weekly_revenue'=>$weekly]);
    }

    $input = body();
    if ($action === 'entry') {
        $owner = trim((string)($input['owner'] ?? ''));
        $phone = trim((string)($input['phone'] ?? ''));
        $plate = strtoupper(trim((string)($input['plate'] ?? '')));
        $type = (string)($input['type'] ?? '');
        $slotId = (int)($input['slot_id'] ?? 0);
        if (!$owner || !$phone || !$plate || !in_array($type,['Car','Bike'],true) || !$slotId)
            respond(false,null,'Please enter owner, phone, plate, vehicle type and slot.',422);

        $pdo->beginTransaction();
        $check = $pdo->prepare("SELECT status FROM parking_slot WHERE slot_id=? FOR UPDATE");
        $check->execute([$slotId]);
        $slot = $check->fetch();
        if (!$slot || $slot['status'] !== 'Available') { $pdo->rollBack(); respond(false,null,'This parking slot is no longer available.',409); }
        $checkVehicle = $pdo->prepare("SELECT vehicle_id FROM vehicle WHERE vehicle_no=?");
        $checkVehicle->execute([$plate]);
        $vehicleId = $checkVehicle->fetchColumn();
        if ($vehicleId) {
            $pdo->rollBack();
            respond(false,null,'This vehicle number already exists. Use a unique vehicle number.',409);
        }
        $q = $pdo->prepare("INSERT INTO customer(name,phone) VALUES(?,?)");
        $q->execute([$owner,$phone]);
        $customerId = (int)$pdo->lastInsertId();
        $q = $pdo->prepare("INSERT INTO vehicle(customer_id,vehicle_no,type) VALUES(?,?,?)");
        $q->execute([$customerId,$plate,$type]);
        $vehicleId = (int)$pdo->lastInsertId();
        $q = $pdo->prepare("INSERT INTO parking_record(vehicle_id,slot_id,status) VALUES(?,?,'Parked')");
        $q->execute([$vehicleId,$slotId]);
        $pdo->prepare("UPDATE parking_slot SET status='Occupied' WHERE slot_id=?")->execute([$slotId]);
        $pdo->commit();
        respond(true,['vehicle_no'=>$plate],'Vehicle entry saved.');
    }

    if ($action === 'exit') {
        $plate = strtoupper(trim((string)($input['plate'] ?? '')));
        if (!$plate) respond(false,null,'Enter a vehicle number.',422);
        $pdo->beginTransaction();
        $q = $pdo->prepare("SELECT pr.record_id,pr.slot_id,pr.entry_time,v.vehicle_no,v.type
            FROM parking_record pr JOIN vehicle v ON v.vehicle_id=pr.vehicle_id
            WHERE v.vehicle_no=? AND pr.status='Parked' FOR UPDATE");
        $q->execute([$plate]);
        $record = $q->fetch();
        if (!$record) { $pdo->rollBack(); respond(false,null,'No parked vehicle found with that number.',404); }
        $q = $pdo->prepare("SELECT rate_per_hour FROM rate WHERE vehicle_type=?");
        $q->execute([$record['type']]);
        $rate = (float)($q->fetchColumn() ?: 50);
        $start = new DateTime($record['entry_time']);
        $now = new DateTime();
        $seconds = max(0, $now->getTimestamp() - $start->getTimestamp());
        $hours = max(1, (int)ceil($seconds / 3600));
        $amount = $hours * $rate;
        $pdo->prepare("UPDATE parking_record SET status='Exited',exit_time=NOW() WHERE record_id=?")->execute([$record['record_id']]);
        $pdo->prepare("UPDATE parking_slot SET status='Available' WHERE slot_id=?")->execute([$record['slot_id']]);
        $pdo->prepare("INSERT INTO payment(record_id,amount,payment_method) VALUES(?,?,'Cash')")->execute([$record['record_id'],$amount]);
        $pdo->commit();
        respond(true,['vehicle_no'=>$plate,'hours'=>$hours,'amount'=>$amount],'Payment recorded.');
    }
    respond(false,null,'Unknown API action.',404);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    error_log((string)$e);
    respond(false,null,'Server/database error. Check config.php and import database.sql.',500);
}
