const express = require('express');
const path = require('path');
const crypto = require('crypto');
//requiresAuth()->Requires an authenticated application session
const { auth, requiresAuth } = require('express-openid-connect');
const { error } = require('console');

require('dotenv').config({
    path: path.join(__dirname, '.env')
});

const app = express();
const PORT = process.env.ADMIN_PORT || 5000;

//csrf config
const CSRF_SECRET = process.env.ADMIN_CSRF_SECRET;
if(!CSRF_SECRET || !/^[a-fA-F0-9]{64}$/.test(CSRF_SECRET)){
    throw new Error('Invalid or missing ADMIN_CSRF_SECRET');
}
const ADMIN_ORIGIN = new URL(process.env.ADMIN_AUTH0_BASE_URL).origin;

app.disable('x-powered-by');

app.use(auth({
    authRequired: false,
    auth0Logout: true,

    secret: process.env.ADMIN_AUTH0_SECRET,
    baseURL: process.env.ADMIN_AUTH0_BASE_URL,
    clientID: process.env.ADMIN_AUTH0_CLIENT_ID,
    clientSecret: process.env.ADMIN_AUTH0_CLIENT_SECRET,
    issuerBaseURL: process.env.ADMIN_AUTH0_ISSUER_BASE_URL,

    session: {
        name: 'technova_admin_session',
        rolling: false,
        absoluteDuration: 900
    },

    authorizationParams: {
        response_type: 'code',
        audience: process.env.ADMIN_API_AUDIENCE,
        scope: [
            'openid',
            'profile',
            'email',
            'create:employees',
            'read:employees',
            'update:employees',
            'activate:employees',
            'deactivate:employees',
            'read:audit_logs'
        ].join(' '),
        connection: 'TechNova-Admin-DB',
        prompt: 'login'
    }
}));

// api authentication middleware
function requireApiAuthentication(req, res, next){
    res.set('Cache-Control', 'no-store');
    if(!req.oidc.isAuthenticated()){
        return res.status(401).json({
            message: 'Authentication required'
        });
    }
    next();
}

//CSRF Token generation
function generateCsrfToken(req){

    const idToken = req.oidc.idToken;

    if(!idToken){
        throw new Error('Authentication session token unavailable');
    }

    return crypto.createHmac('sha256', Buffer.from(CSRF_SECRET, 'hex')).update(idToken).destroy('hex');
}

//validate middleware(verify CSRF token)
function verifyCsrfToken(req, res, next){

    const providedToken = req.get('x-csrf-token');

    if(!providedToken || !/^[a-f0-9]{64}$/.test(providedToken)){
        return res.status(403).json({
            message: 'Invalid or missing CSRF token'
        });
    }

    try{
        const expectedToken = generateCsrfToken(req);

        const providedBuffer = Buffer.from(providedToken, 'hex');

        const expectedBuffer = Buffer.from(expectedToken, 'hex');

        const validToken = crypto.timingSafeEqual(providedBuffer, expectedBuffer);

        if(!validToken){
            return res.status(403).json({
                message: 'Invalid CSRF token'
            });
        }

        next();
    }
    catch(error){
        console.error('CSRF validate failed:', error.name);

        return res.status(403).json({
            message: 'CSRF validate failed'
        });
    }
}

// Implement request origin
function verifyRequestOrigin(req, res, next){
    const origin = req.get('origin');
    if(origin !== ADMIN_ORIGIN){
        return res.status(403).json({
            message: 'Request origin is not allowed'
        });
    }
    next();
}

// JSON content-type validation
function requireJsonContent(req, res, next){
    if(!req.is('application/json')){
        return res.status(415).json({
            message: 'Content-type must be application/json'
        });
    }
    next();
}


app.use(express.static(path.join(__dirname, 'public')));

app.get('/admin', requiresAuth(), (req, res) => {

    res.set('Cache-Control', 'no-store');

    // res.json({
    //     message: 'Authentication successful',
    //     subject: req.oidc.user.sub,
    //     email: req.oidc.user.email
    // });

    res.sendFile(
        path.join(__dirname, 'views', 'dashboard.html')
    );
});

// for integrating admin portal to management api
app.get('/admin/test-api', requiresAuth(), async(req, res) => {

    res.set('Cache-Control', 'no-store');

    try{
        // extract access token
        const accessToken = req.oidc.accessToken;

        if(!accessToken || !accessToken.access_token || accessToken.isExpired()){
            return res.status(401).json({
                message: "Access token mission or expiration. please log in again."
            });
        }

        //fetch()->Sends an HTTP request to the Management API
        const response = await fetch(
            `${process.env.MANAGEMENT_API_BASE_URL}/api/management/test`,
            {
                method: 'GET',
                headers: {
                    //Authorization: Bearer->Presents the OAuth access token
                    Authorization: `Bearer ${accessToken.access_token}`,
                    Accept: 'application/json'
                },
                redirect: 'error',
                signal: AbortSignal.timeout(5000)
            }
        );

        const data = await response.json();

        return res.status(response.status).json(data);
    }
    catch(error){
        console.log("Management API request failed: ", error.name);
        // console.error('Error name:', error.name);
        // console.error('Error message:', error.message);
        // console.error('Error cause:', error.cause?.code);

        return res.status(502).json({
            message: "Unable to communicate with Management API"
        });
    }
});

// connection of admin portal to employee
app.get('/admin/employees', requireApiAuthentication, async (req, res) => {

    res.set('Cache-Control', 'no-store');

    try {

        const accessToken = req.oidc.accessToken;

        if (!accessToken || !accessToken.access_token || accessToken.isExpired()) {
            return res.status(401).json({
                message: 'Please log in again'
            });
        }

        const response = await fetch(
            `${process.env.MANAGEMENT_API_BASE_URL}/api/management/employees`,
            {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${accessToken.access_token}`,
                    Accept: 'application/json'
                },
                redirect: 'error',
                signal: AbortSignal.timeout(5000)
            }
        );

        
        console.log('Response URL:', response.url);
        console.log('Response status:', response.status);
        console.log('Content type:', response.headers.get('content-type'));
        const data = await response.json();

        return res.status(response.status).json(data);

    } catch (error) {

        console.error('Employee API request failed:',error.name);

        return res.status(502).json({
            message: 'Unable to communicate with Management API'
        });
    }
});

// CSRF api creation
app.get('/admin/csrf-token', requireApiAuthentication, (req, res) => {

    try{

        const csrfToken = generateCsrfToken(req);
        return res.json({csrfToken});
    }
    catch(error){
        console.error('CSRF generation failed:', error.name);

        return res.status(500).json({
            message: 'Unable to generate CSRF token'
        });
    }
});

// employee provisioning proxy endpoint
app.post('/admin/employee', requireApiAuthentication, verifyRequestOrigin, 
                            verifyCsrfToken, requireJsonContent, express.json({limit: '10kb'}), async(req, res) => {
        try{

            const accessToken = req.oidc.accessToken;

            if(!accessToken || !accessToken.access_token || accessToken.isExpired()){
                return res.status(401).json({
                    message: 'Please log in again'
                });
            }
            
            const response = await fetch(
                                 `${process.env.MANAGEMENT_API_BASE_URL}/api/management/employees`,
                                 {
                                    method: 'POST',
                                    headers: {
                                        Authorization:
                                              `Bearer ${accessToken.access_token}`,
                                              'Content-Type':'application/json',
                                              Accept: 'application/json'
                                    },
                                    body: JSON.stringify(req.body),
                                    redirect: 'error',
                                    signal: AbortSignal.timeout(10000)
                                 }
            );
            const contentType = response.headers.get('content-type') || '';
            if(!contentType.includes('application/json')){
                console.error('Unexpected Management API response:', response.status);

                return res.status(502).json({
                    message: 'Invalid Management API response'
                });
            }

            const data = await response.json();
            return res.status(response.status).json(data);
        }
        catch(error){
            console.error('Employee Provisioning request is failed:', error.name);
            return res.status(502).json({
                message: 'Unable to communicate with Management API'
            });
        }
    }
);

//json error handler middleware
app.use((err, req, res, next) => {

    if(res.headersSent){
        return next(err);
    }

    const status = err.status || err.statusCode;

    if(status === 400){
        return res.status(400).json({
            message: 'Invalid request body'
        });
    }

    if(status === 413){
        return res.status(413).json({
            message: 'Request body is too large'
        });
    }

    if(status === 415){
        return res.status(415).json({
            message: 'Unsupported request content'
        });
    }

    next(err);
});


app.listen(PORT, '127.0.0.1', () => {
    console.log(`TechNova Admin Portal running on http://localhost:${PORT}`);
});
