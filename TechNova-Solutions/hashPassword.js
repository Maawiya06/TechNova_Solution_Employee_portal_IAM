const bcrypt = require('bcrypt');

async function generateHash(){
    const password = process.env.TEST_PASSWORD;

    if(!password){
        console.log('Test Password is required...');
        return;
    }

    const hash = await bcrypt.hash(password, 12);
    console.log(hash);
}

generateHash();