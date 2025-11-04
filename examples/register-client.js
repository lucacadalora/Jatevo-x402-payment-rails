/**
 * Client Registration Example
 * This script demonstrates how to register an API with the Jatevo x402 Payment Platform
 */

const axios = require('axios');

const PLATFORM_URL = 'http://localhost:3001'; // Payment platform backend

async function registerClient() {
  try {
    console.log('📝 Registering client with Jatevo x402 Payment Platform...\n');
    
    const registrationData = {
      name: "Demo Analytics API",
      email: "demo@example.com",
      walletAddress: "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb3", // Example wallet address
      walletNetwork: "base", // Using Base network
      apiEndpoint: "http://localhost:4000", // The demo client API endpoint
      serviceType: "data", // Type of service
      pricing: "0.05", // $0.05 per request
      webhookUrl: "http://localhost:4000/webhook", // Optional webhook for notifications
      description: "Premium data analytics and text analysis service",
      metadata: {
        features: ["text-analysis", "sentiment-analysis", "keyword-extraction"],
        rateLimit: "100 requests/minute",
      }
    };
    
    const response = await axios.post(
      `${PLATFORM_URL}/api/clients/register`,
      registrationData
    );
    
    const { client } = response.data;
    
    console.log('✅ Client registered successfully!\n');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('IMPORTANT: Save these details securely!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`Client ID: ${client.id}`);
    console.log(`API Key: ${client.apiKey}`);
    console.log(`(This API key will only be shown once!)`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    console.log('📍 Your wrapper endpoint:');
    console.log(`   ${PLATFORM_URL}${client.wrapperEndpoint}\n`);
    
    console.log('💰 Revenue split:');
    console.log(`   Platform fee: ${client.platformFeePercent}%`);
    console.log(`   Your share: ${100 - client.platformFeePercent}%\n`);
    
    console.log('📊 Pricing:');
    console.log(`   $${client.pricing} per request\n`);
    
    console.log('🔗 Next steps:');
    console.log('   1. Start your demo API: node examples/demo-client.js');
    console.log('   2. Users can now access your API through the wrapper endpoint');
    console.log('   3. You\'ll receive 80% of each payment to your wallet\n');
    
    console.log('📚 Example usage for end users:');
    console.log('```javascript');
    console.log('// Users will access your API like this:');
    console.log(`const response = await x402Client.post(
  '${PLATFORM_URL}/api/wrapper/${client.id}/analyze',
  { text: "Analyze this text" }
);`);
    console.log('```\n');
    
    return client;
  } catch (error) {
    console.error('❌ Registration failed:', error.response?.data || error.message);
    process.exit(1);
  }
}

// Run the registration
registerClient().then(client => {
  console.log('🎉 Setup complete! Your API is now monetized with x402 payments.');
});