const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { ratelimit } = require('express-rate-limit');

require('dotenv').config();

const authDB = require('../config/authDB');
const { profile } = require('console');
const { bytes } = require('stream/consumers');
const { emit } = require('cluster');
const { auth } = require('express-openid-connect');
const { AsyncLocalStorage } = require('async_hooks');

const app = express();
const PORT = process.env.AUTH_API_PORT || 4000;
const API_SECRET = process.env.AUTH_API_SECRET;

// check api secret 
if(!API_SECRET || API_SECRET.length < 32){
    console.log("Authentication API secret is missing or too short");
    process.exit(1);
}

//extract data in json
app.disable('x-powered-by');
app.use(express.json({limit: '10kb'}));

// server to server authN
function verifyApiSecret(req, res, next){
    const providedSecret = Buffer.from(req.get('x-api-key') || '');

    const expectedSecret = Buffer.from(API_SECRET);

    if(providedSecret.length !== expectedSecret.length || !crypto.timingSafeEqual(providedSecret, expectedSecret)){
        return res.status(401).json({
            message: 'Unauthorized API request'
        });
    }

    next();
}

// limit excessive authentication request
const authlimiter = ratelimit({
    window: 60 * 1000,
    limit: 20,
    stadardHeaders: true,
    legacyHeaders: false,
    message: {
        message: 'To many request. Try again later.'
    }
});

app.use('/api/auth', authlimiter, verifyApiSecret);

function validEmail(email){
    return typeof email == 'string' && email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function userProfile(user){
    return{
        user_id: String(user.user_id),
        email: user.email,
        email_verified: Boolean(user.email_verified)
    };
}

// Dummy hash reduce timing diffrence for unknown users
const dummyHash = bcrypt.hashSync(
    crypto.randomBytes(32).toString('hex'), 12
);


//login API
app.post('/api/auth/login', async(req, res) =>{
    const{ email, password } = req.body || {};

    if(!validEmail(email) || 
        typeof password !== 'string' || 
        password.length === 0 || 
        Buffer.byteLength(password, 'utf8') > 72){
            return res.status(400).json({
                message: "Invalid request"
            });
        }

    try{
        const [row] = await authDB.execute(
            `SELECT user_id, email, password_hash, email_verified, account_status
             FROM users
             WHERE email = ?
             LIMIT 1`,
             [email.trim()]
        );

        const user = row[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user ? user.password_hash : dummyHash
        );


        if(!user ||
            !passwordMatch ||
            user.account_status !== 'active'
        ){
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        return res.status(200).json(userProfile(user));
    }
    catch(error){
        console.error("Login database error: ", error.code);

        return res.status(500).json({
            message: "Internal Server error"
        });
    }
});


// get user API
app.post('/api/auth/get-user', async(req, res) => {
    const { email } = req.body || {};

    if(!validEmail(email)){
        return res.status(400).json({
            message: "Invalid request"
        });
    }

    try{
        const [row] = await authDB.execute(
            `SELECT user_id, email, email_verified, account_status
                FROM users
                WHERE email = ?
                LIMIT 1`,
            [email.trim()]
        );

        const user = row[0];

        if(!user || user.account_status !== 'active'){
            return res.status(404).json({
                message: "User not found"
            });
        }

        return res.status(200).json(userProfile(user));
    }
    catch(error){
        console.error("Get User Database error: ", error.code);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
});

// Start authentication server
async function startServer(){
    try{
        await authDB.query('SELECT 1');

        console.log('Authentication database connect successfully');

        app.listen(PORT, '127.0.0.1', () => {
            console.log(`Authentication API running on http://127.0.0.1:${PORT}`);
        });
    }
    catch(error){
        console.log(`Authentication database connection fail:`, error.code);
        await authDB.end();
        process.exit(1);
    }
}

startServer();