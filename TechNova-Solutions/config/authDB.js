const mysql = require('mysql2/promise');

const authpool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.AUTH_DB_USER,
    password: process.env.AUTH_DB_PASSWORD,
    database: process.env.DB_NAME,
    allowPublicKeyRetrieval: true,
    waitForConnections: true,
    connectionLimit: 5
});

module.exports = authpool;