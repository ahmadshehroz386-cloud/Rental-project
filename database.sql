CREATE DATABASE IF NOT EXISTS smartpark_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE smartpark_db;

CREATE TABLE IF NOT EXISTS app_user (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'Admin'
);

CREATE TABLE IF NOT EXISTS customer (
  customer_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(100) NULL
);

CREATE TABLE IF NOT EXISTS vehicle (
  vehicle_id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  vehicle_no VARCHAR(30) NOT NULL UNIQUE,
  type ENUM('Car','Bike') NOT NULL,
  model VARCHAR(100) NULL,
  CONSTRAINT fk_vehicle_customer FOREIGN KEY (customer_id) REFERENCES customer(customer_id)
);

CREATE TABLE IF NOT EXISTS parking_slot (
  slot_id INT AUTO_INCREMENT PRIMARY KEY,
  slot_number VARCHAR(10) NOT NULL UNIQUE,
  slot_type ENUM('Standard','VIP') NOT NULL DEFAULT 'Standard',
  floor INT NOT NULL DEFAULT 1,
  status ENUM('Available','Occupied') NOT NULL DEFAULT 'Available'
);

CREATE TABLE IF NOT EXISTS rate (
  rate_id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_type VARCHAR(30) NOT NULL UNIQUE,
  rate_per_hour DECIMAL(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS parking_record (
  record_id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT NOT NULL,
  slot_id INT NOT NULL,
  user_id INT NULL,
  entry_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  exit_time DATETIME NULL,
  status ENUM('Parked','Exited') NOT NULL DEFAULT 'Parked',
  CONSTRAINT fk_record_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicle(vehicle_id),
  CONSTRAINT fk_record_slot FOREIGN KEY (slot_id) REFERENCES parking_slot(slot_id),
  CONSTRAINT fk_record_user FOREIGN KEY (user_id) REFERENCES app_user(user_id),
  INDEX idx_record_status (status),
  INDEX idx_record_entry (entry_time)
);

CREATE TABLE IF NOT EXISTS payment (
  payment_id INT AUTO_INCREMENT PRIMARY KEY,
  record_id INT NOT NULL UNIQUE,
  amount DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(30) NOT NULL DEFAULT 'Cash',
  payment_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_record FOREIGN KEY (record_id) REFERENCES parking_record(record_id)
);

INSERT IGNORE INTO rate (vehicle_type, rate_per_hour) VALUES
('Bike',20.00),('Car',50.00),('VIP',90.00);

INSERT IGNORE INTO parking_slot (slot_number, slot_type, floor, status) VALUES
('A1','Standard',1,'Available'),('A2','Standard',1,'Available'),
('A3','Standard',1,'Available'),('A4','Standard',1,'Available'),
('A5','Standard',1,'Available'),('A6','Standard',1,'Available'),
('B1','Standard',1,'Available'),('B2','Standard',1,'Available'),
('B3','Standard',1,'Available'),('B4','Standard',1,'Available'),
('B5','Standard',1,'Available'),('B6','Standard',1,'Available'),
('C1','Standard',1,'Available'),('C2','Standard',1,'Available'),
('C3','Standard',1,'Available'),('C4','Standard',1,'Available'),
('C5','Standard',1,'Available'),('C6','Standard',1,'Available'),
('D1','Standard',1,'Available'),('D2','Standard',1,'Available'),
('D3','Standard',1,'Available'),('D4','Standard',1,'Available'),
('D5','Standard',1,'Available'),('D6','Standard',1,'Available');
