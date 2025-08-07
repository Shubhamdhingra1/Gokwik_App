import express from 'express';
import bodyParser from 'body-parser';
import { router } from './index'; // Import the named export router from index.ts

const app = express();
const PORT = process.env.PORT || 3000; // Use environment variable or default to 3000


// Middleware to parse JSON bodies
app.use(bodyParser.json());

// Use the router for handling routes
app.use('/api', router); // Prefix all routes with /api

// Start the server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
