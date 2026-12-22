const express = require('express');
const path = require('path');
const{ auth, requiredScopes } = require('express-oauth2-jwt-bearer');

require('dotenv').config({
    path: path.join(__dirname, '.env')
});

// managementDB configuration
const managementDB = require('../config/managementDB');

//--------------------------------------------------------------------------------
const app = express();
const PORT = process.env.MANAGEMENT_PORT || 6001;

app.disable('x-powered-by');

const requiredConfig = [
    'MANAGEMENT_AUTH0_ISSUER_BASE_URL',
    'MANAGEMENT_API_AUDIENCE',
    'MANAGEMENT_ADMIN_CLIENT_ID',
    'MANAGEMENT_ADMIN_USER_ID'
];

for(const key of requiredConfig){
    if(!process.env[key]){
        throw new Error(`Missing configuration: ${key}`);
    }
}

const validateToken = auth({
    issuerBaseURL: process.env.MANAGEMENT_AUTH0_ISSUER_BASE_URL,
    audience: process.env.MANAGEMENT_API_AUDIENCE,
    tokenSigningAlg: 'RS256'
});

function verifyAdministrator(req, res, next){

    const payload = req.auth.payload;

    if(payload.azp !== process.env.MANAGEMENT_ADMIN_CLIENT_ID || payload.sub !== process.env.MANAGEMENT_ADMIN_USER_ID){
        return res.status(403).json({
            message: "Unauthorized administrator idnetity"
        });
    }

    next();
} 

function requirePermission(permission){
    return (req, res, next) => {
        const permissions = req.auth.payload.permissions;

        if(!Array.isArray(permissions) || !permissions.includes(permission)){
            return res.status(403).json({
                message: "Insufficent Permission"
            });
        }
        
        next();
    };
}

app.get('/api/management/test', validateToken, verifyAdministrator, 
              requiredScopes('read:employees'), requirePermission('read:employees'),
              
              async (req, res) => {

                res.set('Cache-Control', 'no-store');

                try{

                    const [employee] = await managementDB.execute(`
                        SELECT 
                            e.employee_id,
                            e.first_name,
                            e.last_name,
                            u.email,
                            e.department,
                            e.destination,
                            u.email_verified,
                            u.account_status,
                            u.created_at
                        FROM employee e
                        INNER JOIN users u
                              ON e.user_id = u.user_id
                        ORDER BY e.employee_id ASC
                        LIMIT 100
                        `);

                    return res.status(200).json({
                        message: 'Employee retrieved successfully',
                        count: employee.length,
                        employees: employee;
                    });
                }
                catch(error){
                    console.error('Employee retrieved failed:', error.code);

                    return res.status(500).json({
                        message: 'Unable to retrived employees'
                    });
            }
        }
    );

app.use((err, req, res, next) => {

    const status = err.status || err.statusCode;

    if(status === 401 || status === 403){
        if(err.headers){
            res.set(err.headers);
        }

        return res.status(status).json({
            message: status === 401
                ? 'Invalid or missing access token'
                : 'Insufficient access rights'
        });
    }

    console.error("Management API error: ", error.name);

    res.status(500).json({
        message: 'Internal server error'
    });
});

// start the server
async function startServer(){

    try{
        const[row] = await managementDB.query('SELECT CURRENT_USER() AS database_identity');

        console.log('Management database connected successfully');

        console.log('Database identity:', row[0].database_identity);

        app.listen(PORT, '127.0.0.1', () =>{
            console.log(`Management API running on http://127.0.0.1:${PORT}`);
        });
    }
    catch(error){
        console.log('Management database connetion failed:', error.code);
        await managementDB.end();
        process.exit(1);
    }
}

startServer();