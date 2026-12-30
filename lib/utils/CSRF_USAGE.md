# CSRF Protection Usage Guide

## Overview

CSRF (Cross-Site Request Forgery) protection has been implemented to secure all state-changing operations in the DevCollab system. This prevents malicious websites from making unauthorized requests on behalf of authenticated users.

## How It Works

1. When a user logs in, a CSRF token is automatically generated and stored (hashed) in their session
2. Client applications must fetch a fresh CSRF token before making state-changing requests
3. The token must be included in the `x-csrf-token` header for POST, PUT, PATCH, DELETE requests
4. The server validates the token before processing the request

## Server-Side Implementation

### Protecting API Routes

To protect an API route, import and use the `validateCsrfFromRequest` function:

```typescript
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';

export async function POST(request: NextRequest) {
    try {
        // Validate CSRF token
        await validateCsrfFromRequest(request);
        
        // Your route logic here
    } catch (error) {
        // Error handling
    }
}
```

### Alternative: Using the HOF Wrapper

You can also use the higher-order function wrapper:

```typescript
import { withCsrfProtection } from '@/lib/utils/csrf-middleware';

async function handlePost(request: NextRequest) {
    // Your route logic here
}

export const POST = withCsrfProtection(handlePost);
```

## Client-Side Implementation

### Fetching a CSRF Token

Before making a state-changing request, fetch a fresh token:

```typescript
// Fetch CSRF token
const response = await fetch('/api/csrf');
const { csrfToken } = await response.json();

// Use token in subsequent requests
await fetch('/api/items', {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'x-csrf-token': csrfToken,
    },
    body: JSON.stringify(data),
});
```

### React Hook Example

Create a custom hook to manage CSRF tokens:

```typescript
import { useState, useEffect } from 'react';

export function useCsrfToken() {
    const [token, setToken] = useState<string | null>(null);
    
    useEffect(() => {
        async function fetchToken() {
            const response = await fetch('/api/csrf');
            const { csrfToken } = await response.json();
            setToken(csrfToken);
        }
        
        fetchToken();
    }, []);
    
    return token;
}

// Usage in component
function MyForm() {
    const csrfToken = useCsrfToken();
    
    async function handleSubmit(data) {
        if (!csrfToken) return;
        
        await fetch('/api/items', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-csrf-token': csrfToken,
            },
            body: JSON.stringify(data),
        });
    }
    
    return <form onSubmit={handleSubmit}>...</form>;
}
```

## Protected Routes

The following API routes are currently protected with CSRF validation:

- `POST /api/items` - Create new task/bug
- `PATCH /api/users/[userId]` - Update user settings

**Note:** All other state-changing routes (POST, PUT, PATCH, DELETE) should also be protected by adding `await validateCsrfFromRequest(request);` to their handlers.

## Security Considerations

1. **Token Storage**: CSRF tokens are stored hashed in the session for security
2. **Token Freshness**: Tokens are regenerated on each fetch to `/api/csrf`
3. **Timing-Safe Comparison**: Token validation uses timing-safe comparison to prevent timing attacks
4. **HTTPS Only**: In production, ensure all requests are over HTTPS
5. **SameSite Cookies**: Session cookies use `sameSite: 'lax'` for additional protection

## Testing

When testing API routes, remember to:

1. Authenticate first to get a session
2. Fetch a CSRF token from `/api/csrf`
3. Include the token in the `x-csrf-token` header

Example test:

```typescript
// Login first
const loginResponse = await fetch('/api/auth/google');
// ... complete OAuth flow

// Get CSRF token
const csrfResponse = await fetch('/api/csrf');
const { csrfToken } = await csrfResponse.json();

// Make protected request
const response = await fetch('/api/items', {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'x-csrf-token': csrfToken,
    },
    body: JSON.stringify(itemData),
});
```

## Troubleshooting

### "CSRF token is required" Error

- Ensure you're including the `x-csrf-token` header in your request
- Verify the header name is exactly `x-csrf-token` (lowercase)

### "Invalid CSRF token" Error

- The token may have expired - fetch a fresh token
- Ensure you're authenticated (have a valid session)
- Check that the token wasn't modified during transmission

### Token Not Working After Login

- CSRF tokens are automatically generated during login
- If issues persist, try fetching a fresh token from `/api/csrf`
