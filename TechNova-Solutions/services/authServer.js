const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { ratelimit } = require('express-rate-limit');

require('dotenv').config();

const authDB = require('../config/authDB');