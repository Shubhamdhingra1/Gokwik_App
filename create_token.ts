import express from 'express';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import axios from 'axios';
dotenv.config();

let SALEOR_API_TOKEN = process.env.SALEOR_API_TOKEN;
let SALEOR_REFRESH_TOKEN = process.env.SALEOR_REFRESH_TOKEN;

// Function to update the token globally
const updateToken = (newToken: string) => {
    SALEOR_API_TOKEN = newToken;
    process.env.SALEOR_API_TOKEN = newToken;
    console.log('Token updated successfully');
};

// Middleware to check and refresh Saleor API token
const checkAndRefreshToken = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const token = SALEOR_API_TOKEN;
    const refreshToken = SALEOR_REFRESH_TOKEN;

    // Check if tokens are available
    if (!token || !refreshToken) {
        console.error('Missing tokens:', { hasToken: !!token, hasRefreshToken: !!refreshToken });
        return res.status(500).json({ error: 'Saleor API token or refresh token is not configured.' });
    }

    // Check if the token is expired
    const expired = isTokenExpired(token);
    if (expired) {
        console.log('Token is expired, attempting to refresh...');
        try {
            const newToken = await refreshSaleorToken(refreshToken);

            if (!newToken) {
                console.error('Failed to refresh token - no token returned');
                return res.status(401).json({ error: 'Failed to refresh token.' });
            }

            updateToken(newToken);
            console.log('Token refreshed successfully');
        } catch (error) {
            console.error('Error during token refresh:', error);
            return res.status(401).json({ error: 'Failed to refresh token.' });
        }
    } else {
        console.log('Token is still valid');
    }

    next();
};

// Function to check if the token is expired
const isTokenExpired = (token: string): boolean => {
    try {
        const decoded: any = jwt.decode(token);
        if (!decoded || !decoded.exp) {
            console.log('Token has no expiration or is invalid');
            return true; 
        }
        const currentTime = Math.floor(Date.now() / 1000); 
        const isExpired = decoded.exp < currentTime;
        console.log(`Token expiration check: current=${currentTime}, expires=${decoded.exp}, expired=${isExpired}`);
        return isExpired;
    } catch (error) {
        console.error('Error decoding token:', error);
        return true;
    }
};

// Function to refresh the Saleor token
const refreshSaleorToken = async (refreshToken: string): Promise<string> => {
    const apiUrl = process.env.SALEOR_API_URL;
    
    if (!apiUrl) {
        throw new Error('SALEOR_API_URL is not configured');
    }

    console.log('Attempting to refresh token at:', apiUrl);
    
    try {
        const response = await axios.post(apiUrl, {
            query: `
                mutation {
                    tokenRefresh(refreshToken: "${refreshToken}") {
                        token
                        errors {
                            field
                            message
                        }
                    }
                }
            `
        }, {
            headers: {
                'Content-Type': 'application/json',
            },
            timeout: 10000 // 10 second timeout
        });

        console.log('Token refresh response status:', response.status);
        
        const { data } = response;
        
        if (!data || !data.data || !data.data.tokenRefresh) {
            console.error('Invalid response structure:', data);
            throw new Error('Invalid response from token refresh');
        }

        const { token, errors } = data.data.tokenRefresh;

        if (errors && errors.length > 0) {
            console.error('Token refresh errors:', errors);
            throw new Error(`Token refresh failed: ${errors.map((e: any) => e.message).join(', ')}`);
        }

        if (!token) {
            console.error('No token returned from refresh');
            throw new Error('No token returned from refresh');
        }

        console.log('Token refresh successful');
        return token;
    } catch (error: any) {
        console.error('Error refreshing Saleor token:', error.message);
        if (error.response) {
            console.error('Response data:', error.response.data);
            console.error('Response status:', error.response.status);
        }
        throw new Error(`Failed to refresh token: ${error.message}`);
    }
};

export { checkAndRefreshToken };
