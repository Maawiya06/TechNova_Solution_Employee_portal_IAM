const express = require("express");
const path = require("path");
require('dotenv').config();

const db = require('./config/db');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

async function StartServer(){
    try{
        await db.query('SELECT 1');
        console.log('MySql database connect successfully');

        app.listen(PORT, () => {
            console.log(`TechNova Solution is running on http://localhost:${PORT}`);
        });
    }
    catch(error){
        console.log("Database connection failed:", error.code);
        await db.end();
        process.exit(1);
    }
}

StartServer();