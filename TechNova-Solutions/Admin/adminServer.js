const express = require("express");
const path = require("path");
const{ auth, requireAuth } = require("express-openid-connect");

require('dotenv').config({
    path: path.join(__dirname, '.env')
});


const app = express();
const PORT = process.env.ADMIN_PORT || 5000;

app.disable('x-powered-by');

