const express = require("express");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const session = require("express-session");

const app = express();
const PORT = 3000;

// ======================================================
// DATABASE SETTINGS
// ======================================================

const DB_HOST = "localhost";
const DB_USER = "root";
const DB_PASSWORD = "";
const DB_NAME = "complaint_management";

// ======================================================
// MIDDLEWARE
// ======================================================

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
    session({
        secret: "CMS_MCA_PROJECT_SECRET_2026",
        resave: false,
        saveUninitialized: false,
        cookie: {
            maxAge: 1000 * 60 * 60 * 4
        }
    })
);

let db;

// ======================================================
// DATABASE SETUP
// ======================================================

async function setupDatabase() {

    try {

        const connection = await mysql.createConnection({
            host: DB_HOST,
            user: DB_USER,
            password: DB_PASSWORD
        });

        await connection.query(
            `CREATE DATABASE IF NOT EXISTS ${DB_NAME}`
        );

        await connection.end();

        db = await mysql.createPool({
            host: DB_HOST,
            user: DB_USER,
            password: DB_PASSWORD,
            database: DB_NAME,
            waitForConnections: true,
            connectionLimit: 10
        });

        // USERS TABLE
        await db.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                student_id VARCHAR(50) UNIQUE,
                email VARCHAR(150) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                role ENUM('student','admin') DEFAULT 'student',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // COMPLAINTS TABLE
        await db.query(`
            CREATE TABLE IF NOT EXISTS complaints (
                id INT AUTO_INCREMENT PRIMARY KEY,
                complaint_no VARCHAR(30) UNIQUE,
                student_id INT NOT NULL,
                subject VARCHAR(200) NOT NULL,
                category VARCHAR(100) NOT NULL,
                description TEXT NOT NULL,
                status ENUM(
                    'Pending',
                    'Received',
                    'Under Review',
                    'In Progress',
                    'Resolved',
                    'Rejected'
                ) DEFAULT 'Pending',
                admin_remark TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    ON UPDATE CURRENT_TIMESTAMP,
                resolved_at DATETIME NULL,
                FOREIGN KEY (student_id)
                    REFERENCES users(id)
                    ON DELETE CASCADE
            )
        `);

        // FEEDBACK TABLE
        await db.query(`
            CREATE TABLE IF NOT EXISTS feedback (
                id INT AUTO_INCREMENT PRIMARY KEY,
                complaint_id INT NOT NULL,
                student_id INT NOT NULL,
                rating INT NOT NULL,
                comment TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(complaint_id),
                FOREIGN KEY (complaint_id)
                    REFERENCES complaints(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (student_id)
                    REFERENCES users(id)
                    ON DELETE CASCADE
            )
        `);

        // DEFAULT ADMIN
        const [admin] = await db.query(
            "SELECT id FROM users WHERE email = ?",
            ["admin@college.com"]
        );

        if (admin.length === 0) {

            const password =
                await bcrypt.hash("Admin@123", 10);

            await db.query(
                `INSERT INTO users
                (name, student_id, email, password, role)
                VALUES (?, ?, ?, ?, 'admin')`,
                [
                    "System Administrator",
                    "ADMIN001",
                    "admin@college.com",
                    password
                ]
            );

            console.log("Default admin account created.");
        }

        console.log("Database connected successfully.");

    } catch (error) {

        console.error("DATABASE ERROR:");
        console.error(error.message);

        process.exit(1);
    }
}

// ======================================================
// HELPER FUNCTIONS
// ======================================================

function loggedIn(req) {
    return req.session.user != null;
}

function isStudent(req) {
    return (
        loggedIn(req) &&
        req.session.user.role === "student"
    );
}

function isAdmin(req) {
    return (
        loggedIn(req) &&
        req.session.user.role === "admin"
    );
}

function escapeHTML(value) {

    if (value === null || value === undefined) {
        return "";
    }

    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function statusClass(status) {

    if (status === "Pending") return "pending";
    if (status === "Received") return "received";
    if (status === "Under Review") return "review";
    if (status === "In Progress") return "progress";
    if (status === "Resolved") return "resolved";
    if (status === "Rejected") return "rejected";

    return "";
}

function formatDate(date) {

    if (!date) return "-";

    return new Date(date).toLocaleString("en-IN");
}

// ======================================================
// COMMON PAGE DESIGN
// ======================================================

function page(title, content, user = null) {

    let nav = `
        <a href="/">Home</a>
        <a href="/login">Login</a>
        <a href="/register">Register</a>
    `;

    if (user && user.role === "student") {

        nav = `
            <a href="/">Home</a>
            <a href="/dashboard">Dashboard</a>
            <a href="/complaint">New Complaint</a>
            <a href="/my-complaints">My Complaints</a>
            <a href="/profile">Profile</a>
            <a href="/logout">Logout</a>
        `;
    }

    if (user && user.role === "admin") {

        nav = `
            <a href="/">Home</a>
            <a href="/admin">Dashboard</a>
            <a href="/admin/complaints">Complaints</a>
            <a href="/admin/students">Students</a>
            <a href="/logout">Logout</a>
        `;
    }

    return `
<!DOCTYPE html>

<html>

<head>

<meta charset="UTF-8">

<meta name="viewport"
content="width=device-width, initial-scale=1.0">

<title>${escapeHTML(title)}
 - Complaint Management System</title>

<style>

* {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
}

body {
    font-family:
    Arial, Helvetica, sans-serif;
    background: #f4f7fb;
    color: #222;
    line-height: 1.6;
}

nav {
    background: #123b70;
    color: white;
    padding: 15px 5%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 20px;
    flex-wrap: wrap;
}

.logo {
    font-size: 23px;
    font-weight: bold;
}

.nav-links {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
}

.nav-links a {
    color: white;
    text-decoration: none;
    padding: 9px 13px;
    border-radius: 6px;
}

.nav-links a:hover {
    background: #245a9c;
}

.hero {
    min-height: 500px;
    padding: 70px 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    background:
    linear-gradient(
        rgba(18,59,112,.94),
        rgba(18,59,112,.94)
    );
    color: white;
}

.hero-content {
    max-width: 900px;
}

.hero h1 {
    font-size: 48px;
    margin-bottom: 15px;
}

.hero p {
    font-size: 19px;
    margin-bottom: 30px;
}

.container {
    width: 92%;
    max-width: 1200px;
    margin: 35px auto;
}

.card {
    background: white;
    padding: 28px;
    border-radius: 14px;
    margin-bottom: 25px;
    box-shadow:
    0 5px 20px rgba(0,0,0,.07);
}

.card h2 {
    color: #123b70;
    margin-bottom: 18px;
}

.btn {
    display: inline-block;
    border: none;
    padding: 11px 19px;
    border-radius: 7px;
    background: #123b70;
    color: white;
    text-decoration: none;
    cursor: pointer;
    font-weight: bold;
}

.btn:hover {
    opacity: .88;
}

.btn-light {
    background: white;
    color: #123b70;
    margin: 5px;
}

.btn-danger {
    background: #c62828;
}

.btn-green {
    background: #218838;
}

.features {
    display: grid;
    grid-template-columns:
    repeat(auto-fit,minmax(220px,1fr));
    gap: 20px;
}

.feature {
    background: white;
    padding: 25px;
    text-align: center;
    border-radius: 12px;
    box-shadow:
    0 4px 15px rgba(0,0,0,.06);
}

.feature-icon {
    font-size: 42px;
}

.feature h3 {
    color: #123b70;
    margin: 10px 0;
}

form {
    max-width: 700px;
    margin: auto;
}

label {
    display: block;
    margin-top: 15px;
    margin-bottom: 6px;
    font-weight: bold;
}

input,
select,
textarea {
    width: 100%;
    padding: 12px;
    border: 1px solid #ccd3dc;
    border-radius: 7px;
    font-size: 15px;
}

textarea {
    min-height: 130px;
    resize: vertical;
}

input:focus,
select:focus,
textarea:focus {
    outline: 2px solid #b8d3f5;
}

.alert {
    padding: 14px;
    border-radius: 8px;
    background: #ffe4e4;
    color: #a40000;
    margin-bottom: 20px;
}

.success {
    background: #ddf5e3;
    color: #176b2b;
}

.info {
    background: #e5f1ff;
    color: #154c82;
}

.stats {
    display: grid;
    grid-template-columns:
    repeat(auto-fit,minmax(170px,1fr));
    gap: 18px;
    margin-bottom: 30px;
}

.stat {
    background: white;
    padding: 22px;
    text-align: center;
    border-radius: 12px;
    box-shadow:
    0 4px 15px rgba(0,0,0,.06);
}

.stat h2 {
    color: #123b70;
    font-size: 32px;
}

.stat p {
    color: #666;
}

table {
    width: 100%;
    border-collapse: collapse;
    background: white;
}

th,
td {
    padding: 12px;
    border-bottom: 1px solid #ddd;
    vertical-align: top;
}

th {
    background: #123b70;
    color: white;
}

tr:hover {
    background: #f8fbff;
}

.status {
    display: inline-block;
    padding: 5px 11px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: bold;
}

.pending {
    background: #fff0bd;
    color: #795500;
}

.received {
    background: #dcecff;
    color: #154c82;
}

.review {
    background: #e8ddff;
    color: #57328b;
}

.progress {
    background: #d6ecff;
    color: #14517c;
}

.resolved {
    background: #d9f5df;
    color: #176b2b;
}

.rejected {
    background: #ffdede;
    color: #a40000;
}

.dashboard-title {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 25px;
}

.profile-grid {
    display: grid;
    grid-template-columns:
    repeat(auto-fit,minmax(230px,1fr));
    gap: 20px;
}

.profile-box {
    background: #f7faff;
    padding: 18px;
    border-radius: 9px;
}

.profile-box strong {
    display: block;
    color: #123b70;
}

.timeline {
    position: relative;
    margin: 30px 0;
    padding-left: 35px;
}

.timeline::before {
    content: "";
    position: absolute;
    left: 10px;
    top: 0;
    bottom: 0;
    width: 3px;
    background: #c9d7e8;
}

.timeline-item {
    position: relative;
    margin-bottom: 25px;
}

.timeline-item::before {
    content: "";
    position: absolute;
    left: -31px;
    top: 5px;
    width: 14px;
    height: 14px;
    background: #123b70;
    border-radius: 50%;
}

.timeline-item h3 {
    color: #123b70;
}

.timeline-item small {
    color: #777;
}

.search-box {
    display: grid;
    grid-template-columns:
    2fr 1fr auto;
    gap: 10px;
    margin-bottom: 20px;
}

.rating {
    display: flex;
    gap: 8px;
    flex-direction: row-reverse;
    justify-content: flex-end;
}

.rating input {
    display: none;
}

.rating label {
    font-size: 30px;
    cursor: pointer;
    color: #ccc;
    margin: 0;
}

.rating input:checked ~ label {
    color: #f5b301;
}

footer {
    margin-top: 60px;
    background: #123b70;
    color: white;
    padding: 25px;
    text-align: center;
}

.small {
    font-size: 13px;
    color: #777;
}

@media(max-width:750px) {

    .hero h1 {
        font-size: 34px;
    }

    .search-box {
        grid-template-columns: 1fr;
    }

    table {
        display: block;
        overflow-x: auto;
    }

    nav {
        justify-content: center;
    }

}

</style>

</head>

<body>

<nav>

<div class="logo">
CMS
</div>

<div class="nav-links">
${nav}
</div>

</nav>

${content}

<footer>

<p>
<strong>Complaint Management System</strong>
</p>

<p>
Student Complaint Resolution Portal
</p>

<p class="small">
MCA Major Project
</p>

</footer>

</body>

</html>
`;
}

// ======================================================
// HOME PAGE
// ======================================================

app.get("/", (req, res) => {

    res.send(
        page(
            "Home",
            `

<section class="hero">

<div class="hero-content">

<h1>
Complaint Management System
</h1>

<p>
Submit complaints, track their progress,
and receive transparent resolutions
through one centralized platform.
</p>

<a href="/complaint"
class="btn btn-light">
Submit Complaint
</a>

<a href="/login"
class="btn btn-light">
Login
</a>

</div>

</section>

<div class="container">

<div class="card">

<h2>
Welcome to the Complaint Management System
</h2>

<p>
The Complaint Management System is a
web-based platform designed to simplify
the process of registering, tracking,
managing and resolving student complaints.
</p>

<br>

<p>
Students can submit complaints online and
monitor their status. Administrators can
review complaints, assign statuses, add
remarks and monitor the overall complaint
resolution process.
</p>

</div>

<div class="features">

<div class="feature">

<div class="feature-icon">📝</div>

<h3>
Easy Complaint Submission
</h3>

<p>
Students can submit complaints from
anywhere through the online portal.
</p>

</div>

<div class="feature">

<div class="feature-icon">🔍</div>

<h3>
Complaint Tracking
</h3>

<p>
Track every complaint using its
unique complaint number.
</p>

</div>

<div class="feature">

<div class="feature-icon">📊</div>

<h3>
Admin Dashboard
</h3>

<p>
Administrators can monitor complaint
statistics and status.
</p>

</div>

<div class="feature">

<div class="feature-icon">🔐</div>

<h3>
Secure Access
</h3>

<p>
Separate student and administrator
access using login sessions.
</p>

</div>

</div>

</div>

`,
            req.session.user
        )
    );
});

// ======================================================
// REGISTER
// ======================================================

app.get("/register", (req, res) => {

    res.send(
        page(
            "Register",
            `

<div class="container">

<div class="card">

<h2>
Student Registration
</h2>

<form method="POST"
action="/register">

<label>
Full Name
</label>

<input
type="text"
name="name"
required
placeholder="Enter full name">

<label>
Student ID
</label>

<input
type="text"
name="student_id"
required
placeholder="Example: MCA2026001">

<label>
Email
</label>

<input
type="email"
name="email"
required
placeholder="Enter email">

<label>
Password
</label>

<input
type="password"
name="password"
required
minlength="6"
placeholder="Minimum 6 characters">

<button class="btn"
type="submit">
Create Account
</button>

</form>

</div>

</div>

`
        )
    );
});

app.post("/register", async (req, res) => {

    try {

        const {
            name,
            student_id,
            email,
            password
        } = req.body;

        if (
            !name ||
            !student_id ||
            !email ||
            !password
        ) {
            return res.send(
                page(
                    "Registration Error",
                    `
                    <div class="container">
                    <div class="card">
                    <div class="alert">
                    All fields are required.
                    </div>
                    <a href="/register"
                    class="btn">
                    Go Back
                    </a>
                    </div>
                    </div>
                    `
                )
            );
        }

        const [existing] = await db.query(
            `SELECT id FROM users
             WHERE email = ?
             OR student_id = ?`,
            [email, student_id]
        );

        if (existing.length > 0) {

            return res.send(
                page(
                    "Registration Error",
                    `
                    <div class="container">
                    <div class="card">

                    <div class="alert">
                    Email or Student ID already exists.
                    </div>

                    <a href="/register"
                    class="btn">
                    Try Again
                    </a>

                    </div>
                    </div>
                    `
                )
            );
        }

        const hashedPassword =
            await bcrypt.hash(password, 10);

        await db.query(
            `INSERT INTO users
            (name, student_id, email, password, role)
            VALUES (?, ?, ?, ?, 'student')`,
            [
                name,
                student_id,
                email,
                hashedPassword
            ]
        );

        res.send(
            page(
                "Registration Successful",
                `
                <div class="container">

                <div class="card">

                <div class="alert success">
                Registration completed successfully.
                </div>

                <h2>
                Welcome ${escapeHTML(name)}
                </h2>

                <p>
                Your student account has been created.
                </p>

                <br>

                <a href="/login"
                class="btn">
                Login Now
                </a>

                </div>

                </div>
                `
            )
        );

    } catch (error) {

        res.status(500).send(
            "Registration Error: " +
            error.message
        );
    }
});

// ======================================================
// LOGIN
// ======================================================

app.get("/login", (req, res) => {

    res.send(
        page(
            "Login",
            `

<div class="container">

<div class="card">

<h2>
Login
</h2>

<form method="POST"
action="/login">

<label>
Email
</label>

<input
type="email"
name="email"
required
placeholder="Enter email">

<label>
Password
</label>

<input
type="password"
name="password"
required
placeholder="Enter password">

<button class="btn"
type="submit">
Login
</button>

</form>

<br>

<p class="small">
Students: use your registered email.
</p>

</div>

</div>

`
        )
    );
});

app.post("/login", async (req, res) => {

    try {

        const {
            email,
            password
        } = req.body;

        const [users] = await db.query(
            `SELECT * FROM users
             WHERE email = ?`,
            [email]
        );

        if (users.length === 0) {

            return res.send(
                page(
                    "Login Error",
                    `
                    <div class="container">
                    <div class="card">

                    <div class="alert">
                    Invalid email or password.
                    </div>

                    <a href="/login"
                    class="btn">
                    Try Again
                    </a>

                    </div>
                    </div>
                    `
                )
            );
        }

        const user = users[0];

        const correct =
            await bcrypt.compare(
                password,
                user.password
            );

        if (!correct) {

            return res.send(
                page(
                    "Login Error",
                    `
                    <div class="container">
                    <div class="card">

                    <div class="alert">
                    Invalid email or password.
                    </div>

                    <a href="/login"
                    class="btn">
                    Try Again
                    </a>

                    </div>
                    </div>
                    `
                )
            );
        }

        req.session.user = {
            id: user.id,
            name: user.name,
            student_id: user.student_id,
            email: user.email,
            role: user.role
        };

        if (user.role === "admin") {
            return res.redirect("/admin");
        }

        res.redirect("/dashboard");

    } catch (error) {

        res.status(500).send(
            "Login Error: " +
            error.message
        );
    }
});

// ======================================================
// LOGOUT
// ======================================================

app.get("/logout", (req, res) => {

    req.session.destroy(() => {
        res.redirect("/");
    });

});

// ======================================================
// STUDENT DASHBOARD
// ======================================================

app.get("/dashboard", async (req, res) => {

    if (!isStudent(req)) {
        return res.redirect("/login");
    }

    const user = req.session.user;

    const [counts] = await db.query(
        `SELECT
        COUNT(*) total,
        SUM(status='Pending') pending,
        SUM(status='In Progress') progress,
        SUM(status='Resolved') resolved
        FROM complaints
        WHERE student_id = ?`,
        [user.id]
    );

    const [recent] = await db.query(
        `SELECT *
         FROM complaints
         WHERE student_id = ?
         ORDER BY created_at DESC
         LIMIT 5`,
        [user.id]
    );

    let rows = "";

    recent.forEach(c => {

        rows += `
        <tr>

        <td>
        ${escapeHTML(c.complaint_no)}
        </td>

        <td>
        ${escapeHTML(c.subject)}
        </td>

        <td>
        <span class="status ${statusClass(c.status)}">
        ${escapeHTML(c.status)}
        </span>
        </td>

        <td>
        ${formatDate(c.created_at)}
        </td>

        <td>
        <a href="/track/${c.id}"
        class="btn">
        Track
        </a>
        </td>

        </tr>
        `;
    });

    if (!rows) {

        rows = `
        <tr>
        <td colspan="5">
        No complaints submitted yet.
        </td>
        </tr>
        `;
    }

    res.send(
        page(
            "Student Dashboard",
            `

<div class="container">

<div class="dashboard-title">

<div>

<h1>
Student Dashboard
</h1>

<p>
Welcome, ${escapeHTML(user.name)}
</p>

</div>

<a href="/complaint"
class="btn">
+ New Complaint
</a>

</div>

<div class="stats">

<div class="stat">
<h2>${counts[0].total || 0}</h2>
<p>Total Complaints</p>
</div>

<div class="stat">
<h2>${counts[0].pending || 0}</h2>
<p>Pending</p>
</div>

<div class="stat">
<h2>${counts[0].progress || 0}</h2>
<p>In Progress</p>
</div>

<div class="stat">
<h2>${counts[0].resolved || 0}</h2>
<p>Resolved</p>
</div>

</div>

<div class="card">

<h2>
Recent Complaints
</h2>

<table>

<thead>

<tr>
<th>Complaint No.</th>
<th>Subject</th>
<th>Status</th>
<th>Date</th>
<th>Action</th>
</tr>

</thead>

<tbody>
${rows}
</tbody>

</table>

</div>

</div>

`,
            user
        )
    );
});

// ======================================================
// STUDENT PROFILE
// ======================================================

app.get("/profile", async (req, res) => {

    if (!isStudent(req)) {
        return res.redirect("/login");
    }

    const [users] = await db.query(
        `SELECT *
         FROM users
         WHERE id = ?`,
        [req.session.user.id]
    );

    const user = users[0];

    res.send(
        page(
            "My Profile",
            `

<div class="container">

<div class="card">

<h2>
Student Profile
</h2>

<div class="profile-grid">

<div class="profile-box">
<strong>Name</strong>
${escapeHTML(user.name)}
</div>

<div class="profile-box">
<strong>Student ID</strong>
${escapeHTML(user.student_id)}
</div>

<div class="profile-box">
<strong>Email</strong>
${escapeHTML(user.email)}
</div>

<div class="profile-box">
<strong>Account Type</strong>
Student
</div>

<div class="profile-box">
<strong>Registered On</strong>
${formatDate(user.created_at)}
</div>

</div>

</div>

</div>

`,
            req.session.user
        )
    );
});

// ======================================================
// SUBMIT COMPLAINT
// ======================================================

app.get("/complaint", (req, res) => {

    if (!isStudent(req)) {
        return res.redirect("/login");
    }

    res.send(
        page(
            "Submit Complaint",
            `

<div class="container">

<div class="card">

<h2>
Submit New Complaint
</h2>

<form method="POST"
action="/complaint">

<label>
Student ID
</label>

<input
type="text"
value="${escapeHTML(
    req.session.user.student_id
)}"
readonly>

<label>
Complaint Subject
</label>

<input
type="text"
name="subject"
required
placeholder="Example: Classroom fan not working">

<label>
Category
</label>

<select
name="category"
required>

<option value="">
Select Category
</option>

<option>Academic</option>
<option>Examination</option>
<option>Faculty</option>
<option>Infrastructure</option>
<option>Library</option>
<option>Hostel</option>
<option>Canteen</option>
<option>Transport</option>
<option>Fees</option>
<option>Other</option>

</select>

<label>
Complaint Description
</label>

<textarea
name="description"
required
placeholder="Explain your complaint clearly"></textarea>

<button
class="btn"
type="submit">
Submit Complaint
</button>

</form>

</div>

</div>

`,
            req.session.user
        )
    );
});

app.post("/complaint", async (req, res) => {

    if (!isStudent(req)) {
        return res.redirect("/login");
    }

    try {

        const {
            subject,
            category,
            description
        } = req.body;

        const [result] = await db.query(
            `INSERT INTO complaints
            (complaint_no, student_id,
             subject, category, description)
            VALUES (?, ?, ?, ?, ?)`,
            [
                "TEMP",
                req.session.user.id,
                subject,
                category,
                description
            ]
        );

        const complaintNo =
            "CMP" +
            new Date().getFullYear() +
            String(result.insertId).padStart(5, "0");

        await db.query(
            `UPDATE complaints
             SET complaint_no = ?
             WHERE id = ?`,
            [
                complaintNo,
                result.insertId
            ]
        );

        res.send(
            page(
                "Complaint Submitted",
                `

<div class="container">

<div class="card">

<div class="alert success">

Complaint submitted successfully.

</div>

<h2>
Complaint Registered
</h2>

<p>
Your complaint number is:
</p>

<h2>
${complaintNo}
</h2>

<p>
Please use this number to track your complaint.
</p>

<br>

<a href="/track/${result.insertId}"
class="btn">
Track Complaint
</a>

</div>

</div>

`,
                req.session.user
            )
        );

    } catch (error) {

        res.status(500).send(
            "Complaint Error: " +
            error.message
        );
    }
});

// ======================================================
// MY COMPLAINTS
// ======================================================

app.get("/my-complaints", async (req, res) => {

    if (!isStudent(req)) {
        return res.redirect("/login");
    }

    const search =
        req.query.search || "";

    const status =
        req.query.status || "";

    let query = `
        SELECT *
        FROM complaints
        WHERE student_id = ?
    `;

    const values = [
        req.session.user.id
    ];

    if (search) {

        query += `
        AND
        (
            complaint_no LIKE ?
            OR subject LIKE ?
            OR category LIKE ?
        )
        `;

        values.push(
            `%${search}%`,
            `%${search}%`,
            `%${search}%`
        );
    }

    if (status) {

        query += `
        AND status = ?
        `;

        values.push(status);
    }

    query += `
        ORDER BY created_at DESC
    `;

    const [complaints] =
        await db.query(query, values);

    let rows = "";

    complaints.forEach(c => {

        rows += `
        <tr>

        <td>
        ${escapeHTML(c.complaint_no)}
        </td>

        <td>
        ${escapeHTML(c.subject)}
        </td>

        <td>
        ${escapeHTML(c.category)}
        </td>

        <td>
        <span class="status ${statusClass(c.status)}">
        ${escapeHTML(c.status)}
        </span>
        </td>

        <td>
        ${formatDate(c.created_at)}
        </td>

        <td>
        <a href="/track/${c.id}"
        class="btn">
        View
        </a>
        </td>

        </tr>
        `;
    });

    if (!rows) {

        rows = `
        <tr>
        <td colspan="6">
        No complaints found.
        </td>
        </tr>
        `;
    }

    res.send(
        page(
            "My Complaints",
            `

<div class="container">

<div class="card">

<h2>
My Complaints
</h2>

<form method="GET"
action="/my-complaints">

<div class="search-box">

<input
type="text"
name="search"
value="${escapeHTML(search)}"
placeholder="Search complaint...">

<select name="status">

<option value="">
All Status
</option>

<option
${status === "Pending"
? "selected" : ""}>
Pending
</option>

<option
${status === "Received"
? "selected" : ""}>
Received
</option>

<option
${status === "Under Review"
? "selected" : ""}>
Under Review
</option>

<option
${status === "In Progress"
? "selected" : ""}>
In Progress
</option>

<option
${status === "Resolved"
? "selected" : ""}>
Resolved
</option>

<option
${status === "Rejected"
? "selected" : ""}>
Rejected
</option>

</select>

<button
class="btn"
type="submit">
Search
</button>

</div>

</form>

<table>

<thead>

<tr>

<th>Complaint No.</th>
<th>Subject</th>
<th>Category</th>
<th>Status</th>
<th>Date</th>
<th>Action</th>

</tr>

</thead>

<tbody>
${rows}
</tbody>

</table>

</div>

</div>

`,
            req.session.user
        )
    );
});

// ======================================================
// COMPLAINT TRACKING
// ======================================================

app.get("/track/:id", async (req, res) => {

    if (!isStudent(req)) {
        return res.redirect("/login");
    }

    const [complaints] =
        await db.query(
            `SELECT *
             FROM complaints
             WHERE id = ?
             AND student_id = ?`,
            [
                req.params.id,
                req.session.user.id
            ]
        );

    if (complaints.length === 0) {

        return res.send(
            page(
                "Complaint Not Found",
                `
                <div class="container">
                <div class="card">

                <div class="alert">
                Complaint not found.
                </div>

                </div>
                </div>
                `,
                req.session.user
            )
        );
    }

    const c = complaints[0];

    const statuses = [
        "Pending",
        "Received",
        "Under Review",
        "In Progress",
        "Resolved"
    ];

    let timeline = "";

    statuses.forEach((s, index) => {

        let active = "";

        const currentIndex =
            statuses.indexOf(c.status);

        if (
            index <= currentIndex &&
            c.status !== "Rejected"
        ) {
            active = "style='opacity:1'";
        } else {
            active = "style='opacity:.45'";
        }

        timeline += `
        <div class="timeline-item"
        ${active}>

        <h3>
        ${s}
        </h3>

        <small>
        Complaint status stage
        </small>

        </div>
        `;
    });

    if (c.status === "Rejected") {

        timeline += `
        <div class="timeline-item">

        <h3>
        ❌ Rejected
        </h3>

        <small>
        This complaint was rejected by the administrator.
        </small>

        </div>
        `;
    }

    const [feedback] =
        await db.query(
            `SELECT *
             FROM feedback
             WHERE complaint_id = ?`,
            [c.id]
        );

    let feedbackHTML = "";

    if (c.status === "Resolved") {

        if (feedback.length === 0) {

            feedbackHTML = `

            <div class="card">

            <h2>
            Give Your Feedback
            </h2>

            <form method="POST"
            action="/feedback/${c.id}">

            <label>
            Rating
            </label>

            <select name="rating"
            required>

            <option value="">
            Select Rating
            </option>

            <option value="5">
            ⭐⭐⭐⭐⭐ Excellent
            </option>

            <option value="4">
            ⭐⭐⭐⭐ Good
            </option>

            <option value="3">
            ⭐⭐⭐ Average
            </option>

            <option value="2">
            ⭐⭐ Poor
            </option>

            <option value="1">
            ⭐ Very Poor
            </option>

            </select>

            <label>
            Comment
            </label>

            <textarea
            name="comment"
            placeholder="Share your feedback"></textarea>

            <button class="btn"
            type="submit">
            Submit Feedback
            </button>

            </form>

            </div>

            `;

        } else {

            feedbackHTML = `

            <div class="card">

            <h2>
            Your Feedback
            </h2>

            <p>
            Rating:
            ${"⭐".repeat(feedback[0].rating)}
            </p>

            <p>
            ${escapeHTML(
                feedback[0].comment || ""
            )}
            </p>

            </div>
            `;
        }
    }

    res.send(
        page(
            "Track Complaint",
            `

<div class="container">

<div class="card">

<h2>
Complaint Details
</h2>

<div class="profile-grid">

<div class="profile-box">
<strong>Complaint Number</strong>
${escapeHTML(c.complaint_no)}
</div>

<div class="profile-box">
<strong>Subject</strong>
${escapeHTML(c.subject)}
</div>

<div class="profile-box">
<strong>Category</strong>
${escapeHTML(c.category)}
</div>

<div class="profile-box">
<strong>Status</strong>

<span class="status ${statusClass(c.status)}">
${escapeHTML(c.status)}
</span>

</div>

<div class="profile-box">
<strong>Submitted</strong>
${formatDate(c.created_at)}
</div>

<div class="profile-box">
<strong>Last Updated</strong>
${formatDate(c.updated_at)}
</div>

</div>

<br>

<h3>
Description
</h3>

<p>
${escapeHTML(c.description)}
</p>

<br>

<h3>
Admin Remark
</h3>

<p>
${escapeHTML(
    c.admin_remark ||
    "No remark has been added yet."
)}
</p>

</div>

<div class="card">

<h2>
Complaint Tracking
</h2>

<div class="timeline">

${timeline}

</div>

</div>

${feedbackHTML}

</div>

`,
            req.session.user
        )
    );
});

// ======================================================
// FEEDBACK
// ======================================================

app.post("/feedback/:id", async (req, res) => {

    if (!isStudent(req)) {
        return res.redirect("/login");
    }

    try {

        const {
            rating,
            comment
        } = req.body;

        const [complaints] =
            await db.query(
                `SELECT id
                 FROM complaints
                 WHERE id = ?
                 AND student_id = ?
                 AND status = 'Resolved'`,
                [
                    req.params.id,
                    req.session.user.id
                ]
            );

        if (complaints.length === 0) {

            return res.send(
                "Feedback cannot be submitted."
            );
        }

        await db.query(
            `INSERT INTO feedback
            (complaint_id, student_id,
             rating, comment)
            VALUES (?, ?, ?, ?)`,
            [
                req.params.id,
                req.session.user.id,
                rating,
                comment
            ]
        );

        res.redirect(
            "/track/" + req.params.id
        );

    } catch (error) {

        res.status(500).send(
            "Feedback Error: " +
            error.message
        );
    }
});

// ======================================================
// ADMIN DASHBOARD
// ======================================================

app.get("/admin", async (req, res) => {

    if (!isAdmin(req)) {
        return res.redirect("/login");
    }

    const [counts] =
        await db.query(`
        SELECT
        COUNT(*) total,
        SUM(status='Pending') pending,
        SUM(status='Received') received,
        SUM(status='Under Review') review,
        SUM(status='In Progress') progress,
        SUM(status='Resolved') resolved,
        SUM(status='Rejected') rejected
        FROM complaints
        `);

    const [students] =
        await db.query(`
        SELECT COUNT(*) total
        FROM users
        WHERE role='student'
        `);

    const [recent] =
        await db.query(`
        SELECT
        complaints.*,
        users.name,
        users.student_id
        FROM complaints
        JOIN users
        ON complaints.student_id = users.id
        ORDER BY complaints.created_at DESC
        LIMIT 8
        `);

    let rows = "";

    recent.forEach(c => {

        rows += `
        <tr>

        <td>
        ${escapeHTML(c.complaint_no)}
        </td>

        <td>
        ${escapeHTML(c.name)}
        <br>
        <span class="small">
        ${escapeHTML(c.student_id)}
        </span>
        </td>

        <td>
        ${escapeHTML(c.subject)}
        </td>

        <td>
        <span class="status ${statusClass(c.status)}">
        ${escapeHTML(c.status)}
        </span>
        </td>

        <td>
        ${formatDate(c.created_at)}
        </td>

        <td>
        <a href="/admin/view/${c.id}"
        class="btn">
        View
        </a>
        </td>

        </tr>
        `;
    });

    res.send(
        page(
            "Admin Dashboard",
            `

<div class="container">

<div class="dashboard-title">

<div>

<h1>
Admin Dashboard
</h1>

<p>
Complaint Management Overview
</p>

</div>

<a href="/admin/complaints"
class="btn">
Manage Complaints
</a>

</div>

<div class="stats">

<div class="stat">
<h2>
${counts[0].total || 0}
</h2>
<p>Total Complaints</p>
</div>

<div class="stat">
<h2>
${counts[0].pending || 0}
</h2>
<p>Pending</p>
</div>

<div class="stat">
<h2>
${counts[0].review || 0}
</h2>
<p>Under Review</p>
</div>

<div class="stat">
<h2>
${counts[0].progress || 0}
</h2>
<p>In Progress</p>
</div>

<div class="stat">
<h2>
${counts[0].resolved || 0}
</h2>
<p>Resolved</p>
</div>

<div class="stat">
<h2>
${students[0].total || 0}
</h2>
<p>Students</p>
</div>

</div>

<div class="card">

<h2>
Recent Complaints
</h2>

<table>

<thead>

<tr>

<th>Complaint No.</th>
<th>Student</th>
<th>Subject</th>
<th>Status</th>
<th>Date</th>
<th>Action</th>

</tr>

</thead>

<tbody>

${rows}

</tbody>

</table>

</div>

</div>

`,
            req.session.user
        )
    );
});

// ======================================================
// ADMIN COMPLAINT MANAGEMENT
// ======================================================

app.get("/admin/complaints", async (req, res) => {

    if (!isAdmin(req)) {
        return res.redirect("/login");
    }

    const search =
        req.query.search || "";

    const status =
        req.query.status || "";

    const category =
        req.query.category || "";

    let query = `
    SELECT
    complaints.*,
    users.name,
    users.student_id,
    users.email
    FROM complaints
    JOIN users
    ON complaints.student_id = users.id
    WHERE 1=1
    `;

    const values = [];

    if (search) {

        query += `
        AND
        (
        complaints.complaint_no LIKE ?
        OR complaints.subject LIKE ?
        OR users.name LIKE ?
        OR users.student_id LIKE ?
        )
        `;

        values.push(
            `%${search}%`,
            `%${search}%`,
            `%${search}%`,
            `%${search}%`
        );
    }

    if (status) {

        query += `
        AND complaints.status = ?
        `;

        values.push(status);
    }

    if (category) {

        query += `
        AND complaints.category = ?
        `;

        values.push(category);
    }

    query += `
    ORDER BY complaints.created_at DESC
    `;

    const [complaints] =
        await db.query(query, values);

    let rows = "";

    complaints.forEach(c => {

        rows += `
        <tr>

        <td>
        ${escapeHTML(c.complaint_no)}
        </td>

        <td>
        ${escapeHTML(c.name)}
        <br>
        <span class="small">
        ${escapeHTML(c.student_id)}
        </span>
        </td>

        <td>
        ${escapeHTML(c.subject)}
        </td>

        <td>
        ${escapeHTML(c.category)}
        </td>

        <td>
        <span class="status ${statusClass(c.status)}">
        ${escapeHTML(c.status)}
        </span>
        </td>

        <td>
        <a href="/admin/view/${c.id}"
        class="btn">
        Manage
        </a>
        </td>

        </tr>
        `;
    });

    if (!rows) {

        rows = `
        <tr>
        <td colspan="6">
        No complaints found.
        </td>
        </tr>
        `;
    }

    res.send(
        page(
            "Manage Complaints",
            `

<div class="container">

<div class="card">

<h2>
Manage Complaints
</h2>

<form method="GET"
action="/admin/complaints">

<div class="search-box">

<input
name="search"
value="${escapeHTML(search)}"
placeholder="Search complaint/student...">

<select name="status">

<option value="">
All Status
</option>

<option
${status === "Pending"
? "selected" : ""}>
Pending
</option>

<option
${status === "Received"
? "selected" : ""}>
Received
</option>

<option
${status === "Under Review"
? "selected" : ""}>
Under Review
</option>

<option
${status === "In Progress"
? "selected" : ""}>
In Progress
</option>

<option
${status === "Resolved"
? "selected" : ""}>
Resolved
</option>

<option
${status === "Rejected"
? "selected" : ""}>
Rejected
</option>

</select>

<button class="btn"
type="submit">
Search
</button>

</div>

</form>

<table>

<thead>

<tr>

<th>Complaint No.</th>
<th>Student</th>
<th>Subject</th>
<th>Category</th>
<th>Status</th>
<th>Action</th>

</tr>

</thead>

<tbody>

${rows}

</tbody>

</table>

</div>

</div>

`,
            req.session.user
        )
    );
});

// ======================================================
// ADMIN VIEW COMPLAINT
// ======================================================

app.get("/admin/view/:id", async (req, res) => {

    if (!isAdmin(req)) {
        return res.redirect("/login");
    }

    const [complaints] =
        await db.query(
            `SELECT
            complaints.*,
            users.name,
            users.student_id,
            users.email
            FROM complaints
            JOIN users
            ON complaints.student_id = users.id
            WHERE complaints.id = ?`,
            [req.params.id]
        );

    if (complaints.length === 0) {

        return res.send(
            "Complaint not found."
        );
    }

    const c = complaints[0];

    res.send(
        page(
            "Manage Complaint",
            `

<div class="container">

<div class="card">

<h2>
Complaint Details
</h2>

<div class="profile-grid">

<div class="profile-box">
<strong>Complaint Number</strong>
${escapeHTML(c.complaint_no)}
</div>

<div class="profile-box">
<strong>Student Name</strong>
${escapeHTML(c.name)}
</div>

<div class="profile-box">
<strong>Student ID</strong>
${escapeHTML(c.student_id)}
</div>

<div class="profile-box">
<strong>Email</strong>
${escapeHTML(c.email)}
</div>

<div class="profile-box">
<strong>Category</strong>
${escapeHTML(c.category)}
</div>

<div class="profile-box">
<strong>Date</strong>
${formatDate(c.created_at)}
</div>

</div>

<br>

<h3>
Subject
</h3>

<p>
${escapeHTML(c.subject)}
</p>

<br>

<h3>
Description
</h3>

<p>
${escapeHTML(c.description)}
</p>

</div>

<div class="card">

<h2>
Update Complaint
</h2>

<form method="POST"
action="/admin/update/${c.id}">

<label>
Complaint Status
</label>

<select name="status"
required>

<option
${c.status === "Pending"
? "selected" : ""}>
Pending
</option>

<option
${c.status === "Received"
? "selected" : ""}>
Received
</option>

<option
${c.status === "Under Review"
? "selected" : ""}>
Under Review
</option>

<option
${c.status === "In Progress"
? "selected" : ""}>
In Progress
</option>

<option
${c.status === "Resolved"
? "selected" : ""}>
Resolved
</option>

<option
${c.status === "Rejected"
? "selected" : ""}>
Rejected
</option>

</select>

<label>
Admin Remark
</label>

<textarea
name="remark"
placeholder="Enter action taken or remark">${escapeHTML(
    c.admin_remark || ""
)}</textarea>

<button
class="btn"
type="submit">
Update Complaint
</button>

</form>

</div>

</div>

`,
            req.session.user
        )
    );
});

// ======================================================
// ADMIN UPDATE
// ======================================================

app.post("/admin/update/:id", async (req, res) => {

    if (!isAdmin(req)) {
        return res.redirect("/login");
    }

    try {

        const {
            status,
            remark
        } = req.body;

        let resolvedAt = null;

        if (status === "Resolved") {
            resolvedAt = new Date();
        }

        await db.query(
            `UPDATE complaints
             SET status = ?,
                 admin_remark = ?,
                 resolved_at = ?
             WHERE id = ?`,
            [
                status,
                remark,
                resolvedAt,
                req.params.id
            ]
        );

        res.redirect(
            "/admin/view/" +
            req.params.id
        );

    } catch (error) {

        res.status(500).send(
            "Update Error: " +
            error.message
        );
    }
});

// ======================================================
// ADMIN STUDENT LIST
// ======================================================

app.get("/admin/students", async (req, res) => {

    if (!isAdmin(req)) {
        return res.redirect("/login");
    }

    const [students] =
        await db.query(`
        SELECT
        id,
        name,
        student_id,
        email,
        created_at
        FROM users
        WHERE role='student'
        ORDER BY created_at DESC
        `);

    let rows = "";

    for (const s of students) {

        const [count] =
            await db.query(
                `SELECT COUNT(*) total
                 FROM complaints
                 WHERE student_id = ?`,
                [s.id]
            );

        rows += `
        <tr>

        <td>
        ${escapeHTML(s.name)}
        </td>

        <td>
        ${escapeHTML(s.student_id)}
        </td>

        <td>
        ${escapeHTML(s.email)}
        </td>

        <td>
        ${count[0].total}
        </td>

        <td>
        ${formatDate(s.created_at)}
        </td>

        </tr>
        `;
    }

    if (!rows) {

        rows = `
        <tr>
        <td colspan="5">
        No students registered.
        </td>
        </tr>
        `;
    }

    res.send(
        page(
            "Students",
            `

<div class="container">

<div class="card">

<h2>
Registered Students
</h2>

<table>

<thead>

<tr>
<th>Name</th>
<th>Student ID</th>
<th>Email</th>
<th>Complaints</th>
<th>Registered</th>
</tr>

</thead>

<tbody>

${rows}

</tbody>

</table>

</div>

</div>

`,
            req.session.user
        )
    );
});

// ======================================================
// START SERVER
// ======================================================

async function startServer() {

    await setupDatabase();

    app.listen(
        PORT,
        () => {

            console.log("");
            console.log(
                "===================================="
            );

            console.log(
                "Complaint Management System"
            );

            console.log(
                "===================================="
            );

            console.log(
                `Open: http://localhost:${PORT}`
            );

            console.log(
                "===================================="
            );

            console.log("");

        }
    );
}

startServer();