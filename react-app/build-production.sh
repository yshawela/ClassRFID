#!/bin/bash

# Navigate to the react-app directory
cd "$(dirname "$0")"

# Load environment variables from .env file
if [ -f .env ]; then
  export $(cat .env | xargs)
fi

# Build the React app with Vite, passing environment variables
echo "Building React app for production with environment variables..."
VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY \
VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN \
VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID \
VITE_FIREBASE_STORAGE_BUCKET=$VITE_FIREBASE_STORAGE_BUCKET \
VITE_FIREBASE_MESSAGING_SENDER_ID=$VITE_FIREBASE_MESSAGING_SENDER_ID \
VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID \
VITE_FIREBASE_MEASUREMENT_ID=$VITE_FIREBASE_MEASUREMENT_ID \
VITE_OPENAI_API_KEY=$VITE_OPENAI_API_KEY \
npm run build

echo "Production build completed with environment variables!"
