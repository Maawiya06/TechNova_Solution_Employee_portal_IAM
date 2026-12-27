const express = require('express');
const path = require('path');

const bcrypt = require('bcrypt');
const crypto = require('crypto');

const{ auth, requiredScopes } = require('express-oauth2-jwt-bearer');

require('dotenv').config({
    path: path.join(__dirname, '.env')
});

// managementDB configuration
const managementDB = require('../config/managementDB');
const { permission } = require('process');
const { error } = require('console');
const { fileURLToPath } = require('url');
//const { use } = require('react');

//--------------------------------------------------------------------------------
const app = express();
const PORT = process.env.MANAGEMENT_PORT || 6001;

app.disable('x-powered-by');

// enable json request procession
app.use(express.json({
    limit: '10kb'
}));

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

// employee input validation(for Identity LifeCycle management)
function validateEmployeeInput(body){
    
    if(!body || typeof body !== 'object' || Array.isArray(body)){
        return {error: 'Invalid request body'};
    }

    const allowedFields = [
        'first_name',
        'last_name',
        'email',
        'department',
        'designation'
    ];

    const unexpectedFields = Object.keys(body).filter(
        field => !allowedFields.includes(field)
    );

    if(unexpectedFields.length > 0){
        return{
            error: 'Unexpected fields in request'
        };
    }

    const employee = {};

    for(const field of allowedFields){
        if(typeof body[field] !== 'string'){
            return {
                error: `${field} is required`
            };
        }

        employee[field] = body[field].trim();

        if(employee[field].length === 0){
            return {
                error: `${field} cannot be empty`
            };
        }

        const maxLength = field === 'email' ? 255 : 100;

        if(employee[field].length > maxLength){
            return{
                error: `${field} exceeds maximum length`
            };
        }
    }

    employee.email = employee.email.toLowerCase();

    const corporateEmailPattern = /^[a-z0-9._%+-]+@technova\.example$/;

    if(!corporateEmailPattern.test(employee.email)){
        return{
            error: 'A valid TechNova corporate email is required'
        };
    }

    return {employee};
}

//Audit log function
async function writeAuditLog(dbConnection, actorUserId, action, targetUserId, targetEmail, outcome, details){
    await dbConnection.execute(
        `INSERT INTO audit_logs (
                actor_user_id,
                action,
                target_user_id,
                target_email,
                outcome,
                details
        )
        VALUES (?, ?, ?, ?, ?, ?)`,
        [
            actorUserId,
            action,
            targetUserId,
            targetEmail,
            outcome,
            JSON.stringify(details)
        ]
    );
}

// API Routes
app.get('/api/management/test', validateToken, verifyAdministrator, 
         requiredScopes('read:employees'), requirePermission('read:employees'),
        (req, res) => {
            res.send('Cache-control', 'no-store');

            res.json({
                message: 'Management API access granted',
                administrator: req.auth.payload.sub,
                permission: 'read:employees'
            });
        }
    );
    
// api for retrieved employee by managament API
app.get('/api/management/employees', validateToken, verifyAdministrator, 
              requiredScopes('read:employees'), requirePermission('read:employees'),
              
              async (req, res) => {

                res.set('Cache-Control', 'no-store');

                try{

                    const [employees] = await managementDB.execute(`
                        SELECT 
                            e.employee_id,
                            e.first_name,
                            e.last_name,
                            u.email,
                            e.department,
                            e.designation,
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
                        count: employees.length,
                        employees: employees
                    });
                }
                catch(error){
                    //console.error('Employee retrieved failed:', error.code);

                    console.error('Error name:', error.name);
                    console.error('Error code:', error.code);
                    console.error('Error message:', error.message);
                    console.error('SQL state:', error.sqlState);

                    return res.status(500).json({
                        message: 'Unable to retrived employees'
                });
        }
    }
);

// api employee provisioning
app.post('/api/management/employees', validateToken, verifyAdministrator, requiredScopes('create:employees'),
            requirePermission('create:employees'), async(req, res) => {
                
                res.set('Cache-control', 'no-store');

                const actorUserId = req.auth.payload.sub;

                const validation = validateEmployeeInput(req.body);

                if(validation.error){
                    return res.status(400).json({
                        message: validation.error
                    });
                }

                const employee = validation.employee;

                let connection;
                let transactionStart = false;

                try{
                    const randomPassword = crypto.randomBytes(32).toString('hex');

                    const passwordHash = await bcrypt.hash(randomPassword, 12);

                    connection = await managementDB.getConnection();

                    await connection.beginTransaction();

                    transactionStart = true;

                    // create employee creation
                    const [userResult] = await connection.execute(
                        `INSERT INTO users (
                                email,
                                password_hash,
                                email_verified,
                                account_status
                        )
                        VALUES (?, ?, FALSE, 'inactive')`,
                        [
                            employee.email,
                            passwordHash
                        ]
                    );

                    const userId = userResult.insertId;

                    // create the employee profile
                    const [employeeResult] = await connection.execute(
                        `INSERT INTO employee (
                                user_id,
                                first_name,
                                last_name,
                                department,
                                designation
                        )
                        VALUES (?, ?, ?, ?, ?)`,
                        [
                            userId,
                            employee.first_name,
                            employee.last_name,
                            employee.department,
                            employee.designation
                        ]
                    );

                    //Record the administrator action
                    await writeAuditLog(connection, actorUserId, 'EMPLOYEE_CREATED', userId, employee.email, 'success',
                        {
                            employee_id: employeeResult.insertId,
                            department: employee.department,
                            accout_status: 'inactive'
                        }
                    );

                    await connection.commit(); 
                    transactionStart = false;
                    return res.status(201).json({
                        message: 'Employee provisioned successfully',
                        employee: {
                            user_id: userId,
                            employee_id: employeeResult.insertId,
                            first_name: employee.first_name,
                            last_name: employee.last_name,
                            email: employee.email,
                            department: employee.department,
                            designation: employee.designation,
                            email_verified: false,
                            accout_status: 'inactive'
                        }
                    });
                }
                catch(error){

                    if(connection && transactionStart){
                        try{
                            await connection.rollback();
                        }
                        catch(rollbackError){
                            console.error('Provisioning rollback failed:', rollbackError.code);

                            connection.destroy();
                            connection = null;
                        }
                    }

                    if(connection){
                        connection.release();
                        connection = null;
                    }

                    // Record failed provisioning separately
                    try{
                        await writeAuditLog(managementDB, actorUserId, 'EMPLOYEE_CREATED_FAILED', null, employee.email, 'failure',{
                            reason: error.code === 'ER_DUP_ENTRY' ? 'DUBPLICATE_IDENTITY' : 'PROVISIONING_ERROR'
                        });
                    }
                    catch(auditError){
                        console.error('Failure audit logging failed:', auditError.code);
                    }

                    if(error.code === 'ER_DUP_ENTRY'){
                        return res.status(409).json({
                            message: 'Employee identity already exists'
                        });
                    }

                    console.error('Employee provisioning failed:', error.code || error.name);
                    return res.status(500).json({
                        message: 'Unable to provision employee'
                    });
                }
                finally{
                    if(connection){
                        connection.release();
                }
            }
        }
);     

// global error-handling middleware
app.use((err, req, res, next) => {

    const status = err.status || err.statusCode;

    if(status === 400){
        return res.status(400).json({
            message: 'Invalid request body'
        });

    }

    if(status === 413){
        return res.status(413).json({
            message: 'Request body is to large'
        });
    }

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

    console.error('Management API error:', err.name);
    console.error('Error message:', err.message);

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