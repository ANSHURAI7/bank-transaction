require('dotenv').config();
const mongoose = require('mongoose');
const connectToDB = require('./config/db');
const app = require('./app.v2');

const PORT = process.env.PORT || 3000;

async function bootstrap() {
    // connectToDB() initiates mongoose.connect() without returning its promise,
    // so also wait for mongoose.connection.asPromise() when not yet connected.
    await connectToDB();
    if (mongoose.connection.readyState !== 1) {
        await mongoose.connection.asPromise();
    }

    app.listen(PORT, () => {
        console.log(`Server (v2) is running on port ${PORT}`);
    });
}

bootstrap().catch((error) => {
    console.error('Failed to bootstrap v2 server:', error);
    process.exit(1);
});
