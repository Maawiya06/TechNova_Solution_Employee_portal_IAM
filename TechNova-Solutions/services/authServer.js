const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { ratelimit } = require('express-rate-limit');

require('dotenv').config();

const authDB = require('../config/authDB');

const app = express();
const PORT = process.env.AUTH_API_PORT || 4000;
const API_SECRET = process.env.AUTH_API_SECRET;

