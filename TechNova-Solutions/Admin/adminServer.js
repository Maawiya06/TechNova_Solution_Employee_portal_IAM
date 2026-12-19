const express = require("express");
const path = require("path");
const{ auth, requireAuth } = require("express-openid-connect");

require('dotenv').config({
    path: path.join(__dirname, '.env')
});


const app = express();
const PORT = process.env.ADMIN_PORT || 5000;

app.disable('x-powered-by');

app.user(auth ({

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

app.use(express.static(path.join(__dirname, 'public')));

app.get('/admin', requireAuth(), (req, res) => {
    
    res.set('Cache-control', 'no-store');

    res.json({
        message: 'Authentication successful',
        subject: req.oidc.user.sub,
        email: req.oidc.user.email
    });

});

app.listen(PORT, '127.0.0.1', () => {
    console.log(`TechNova Admin Portal Running on http://localhost:${PORT}`);
});