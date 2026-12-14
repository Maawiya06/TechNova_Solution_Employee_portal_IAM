const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { ratelimit } = require('express-rate-limit');

require('dotenv').config();

const authDB = require('../config/authDB');

const app = express();
const PORT = process.env.AUTH_API_PORT || 4000;
const API_SECRET = process.env.AUTH_API_SECRET;

if(!API_SECRET || API_SECRET.length < 32){
    console.log("Authentication API secret is missing or too short");
    process.exit(1);
}

app.disable('x-powered-by');
app.use(express.json({limit: '10kb'}));