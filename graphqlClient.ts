import fetch from 'node-fetch';
import dotenv from 'dotenv';
dotenv.config();

const SALEOR_API_URL = process.env.SALEOR_API_URL;

interface GraphQLError {
  message: string;
  locations?: { line: number; column: number }[];
  path?: string[];
  extensions?: Record<string, any>;
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: GraphQLError[];
}

export const graphqlRequest = async <T = any>(
  query: string,
  variables?: Record<string, any>
): Promise<T> => {
  // Get the current token from process.env (which gets updated by the middleware)
  const SALEOR_API_TOKEN = process.env.SALEOR_API_TOKEN;
  
  if (!SALEOR_API_TOKEN) {
    throw new Error('SALEOR_API_TOKEN is not configured');
  }

  if (!SALEOR_API_URL) {
    throw new Error('SALEOR_API_URL is not configured');
  }

  console.log('Making GraphQL request to:', SALEOR_API_URL);
  console.log('Using token:', SALEOR_API_TOKEN.substring(0, 10) + '...');
  console.log('Query:', query);
  console.log('Variables:', variables);

  try {
    const response = await fetch(SALEOR_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SALEOR_API_TOKEN}`,
      },
      body: JSON.stringify({
        query,
        variables,
      }),
    });

    console.log('Response status:', response.status);
    console.log('Response headers:', Object.fromEntries(response.headers.entries()));

    const json = (await response.json()) as GraphQLResponse<T>;
    console.log('Response JSON:', JSON.stringify(json, null, 2));

    if (response.ok) {
      if (json.errors && json.errors.length > 0) {
        console.error('GraphQL errors:', json.errors);
        throw new Error(json.errors.map(e => e.message).join(', '));
      }
      return json.data as T;
    } else {
      console.error('GraphQL request failed:', response.status, response.statusText);
      console.error('Response:', json);
      throw new Error(json.errors?.map(e => e.message).join(', ') || 'GraphQL request failed');
    }
  } catch (error: any) {
    console.error('Fetch error:', error.message);
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error(`Network error: ${error.message}`);
    }
    throw error;
  }
};
