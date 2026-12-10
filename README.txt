SMARTPARK – COMPLETE WEBSITE PROJECT

PROJECT FILES
- index.html: Your SmartPark frontend page
- style.css: CSS design
- app.js: Browser-side functionality; calls the PHP API
- api.php: PHP backend API
- config.php: MySQL connection settings
- database.sql: Creates the MySQL database and tables

IMPORTANT
GitHub is for storing code. GitHub Pages cannot run PHP and cannot host a MySQL database.
To make this PHP + MySQL project live, use a web host that supports PHP 8+ and MySQL.
Your local MySQL Workbench database is for local testing/management. The live website must connect to a MySQL database provided by your hosting provider.

LOCAL TESTING (Windows + XAMPP)
1. Install XAMPP.
2. Start Apache and MySQL in XAMPP Control Panel.
3. Copy the project folder to C:\xampp\htdocs\smartpark
4. Open MySQL Workbench and connect to your local MySQL server.
5. Open database.sql and execute it.
6. Open config.php. Default XAMPP values are host=localhost, database=smartpark_db, username=root, password blank. If your MySQL password differs, update it.
7. Open http://localhost/smartpark/
8. Add a vehicle, refresh the page, and confirm it remains saved. Test exit and billing.

GITHUB
1. Create an empty GitHub repository.
2. Upload all project files (not the ZIP file itself; extract it first).
3. Do not upload production passwords or secrets.
4. GitHub stores the code but does not execute api.php.

LIVE HOSTING
1. Choose a host that explicitly supports PHP 8+ and MySQL.
2. Create a MySQL database in the host control panel.
3. Import database.sql into that hosted database.
4. Upload all project files to the hosting web root (often public_html), or connect the host to your GitHub repository if it supports Git deployment.
5. Update config.php with the hosted database host, database name, username and password.
6. Open the domain and test vehicle entry, refresh, exit and history.

SECURITY NOTE
This is a learning/demo admin dashboard. Before public production use, add authentication, access control, CSRF protection, HTTPS, backups, and secure secrets management. Do not publish database passwords in a public GitHub repository.
