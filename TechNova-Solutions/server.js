const express = require("express");
const path = require("path");
const { auth, requiresAuth } = require('express-openid-connect');


require('dotenv').config();

const db = require('./config/db');
const { emitWarning } = require("process");

const app = express();
const PORT = process.env.PORT || 3000;

//Auth0 configuration
app.use(auth({
    authRequired: false,
    auth0Logout: true,
    secret: process.env.AUTH0_SECRET,
    baseURL: process.env.AUTH0_BASE_URL,
    clientID: process.env.AUTH0_CLIENT_ID,
    clientSecret: process.env.AUTH0_CLIENT_SECRET,
    issuerBaseURL: process.env.AUTH0_ISSUER_BASE_URL,
    authorizationParams: {
        response_type: 'code',
        scope: 'openid profile email'
    }
}));

// public frontend
app.use(express.static(path.join(__dirname, 'public')));

// protected employee route
// app.get('/home', requiresAuth(), (req, res) => {
//     res.send('Authentication successfull');
// })

// home route
app.get('/home', requiresAuth(), (req, res) => {
    res.set('Cache-Control', 'no-store');
    //res.json(req.oidc.user);
    res.sendFile(path.join(__dirname, 'views', 'home.html'));
});

// api/employee/profile route
app.get('/api/employee/profile', requiresAuth(), async (req, res) =>{
    res.set('Cache-control', 'no-store');

    try{
        const subject = req.oidc.user.sub;

        const match = /^auth0\|technova-([1-9]\d*)$/.exec(subject);

        if(!match){
            return res.status(403).json({
                message: "Unauthorized employee identity"
            });
        }

        const userId = Number(match[1]);

        if(!Number.isSafeInteger(userId) || userId > 2147483647){
            return res.status(403).json({
                message: 'Invalid employee identity'
            });
        }

        const [rows] = await db.execute(
            `SELECT employee_id, first_name, last_name,
                    department, designation
            FROM employee
            WHERE user_id = ?
            LIMIT 1`,
            [userId]
        );

        if(rows.length === 0){
            return res.status(403).json({
                message: "Employee profile not found"
            });
        }

        return res.json({
            ...rows[0],
            email: req.oidc.user.email
        });
    }
    catch(error){
        console.error('Employee profile error:', error.code);

        return res.status(500).json({
            message: "Unable to retrive employee profile"
        });
    }

});

// start application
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