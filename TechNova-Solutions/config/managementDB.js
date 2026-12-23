const mysql = require('mysql2/promise');

const managementDB = mysql.createPool({

    host: process.env.MANAGEMENT_DB_HOST,
    port: Number(process.env.MANAGEMENT_DB_PORT || 3306),
    user: process.env.MANAGEMENT_DB_USER,
    password: process.env.MANAGEMENT_DB_PASSWORD,
    database: process.env.MANAGEMENT_DB_NAME,

    allowPublicKeyRetrieval:true,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 20
});

module.exports = managementDB;