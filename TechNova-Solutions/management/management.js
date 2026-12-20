const express = require('express');
const path = require('path');
const{ auth, requiredScopes } = require('express-oauth2-jwt-bearer');

const app = express();
const PORT = process.env.MANAGEMENT_PORT || 6000;

app.disable('x-powered-by');

const requiredConfig = [
    'MANAGEMENT_AUTH0_ISSUER_BASE_URL',
    'MANAGEMENT_API_AUDIENCE',
    'MANAGEMENT_ADMIN_CLIENT_ID',
    'MANAGEMENT_ADMIN_USER_ID'
];

