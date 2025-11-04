/**
 * End User Example
 * This demonstrates how end users would interact with a wrapped API through the payment platform
 */

const { withPaymentInterceptor } = require('x402-axios');
const axios = require('axios');
const { privateKeyToAccount } = require('viem/accounts');

// Configuration
const PLATFORM_URL = 'http://localhost:3001';
const CLIENT_ID = 'YOUR_CLIENT_ID_HERE'; // Replace with actual client ID from registration

// User's wallet configuration
const userAccount = privateKeyToAccount('0xYOUR_PRIVATE_KEY_HERE'); // User's private key

// Create axios client with x402 payment interceptor
const paymentClient = withPaymentInterceptor(
  axios.create({ baseURL: PLATFORM_URL }),
  userAccount
);

async function demonstrateUsage() {
  console.log('🚀 Jatevo x402 Payment Platform - End User Example\n');
  console.log('This example shows how users interact with wrapped APIs\n');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  try {
    // Example 1: Text Analysis Request
    console.log('📝 Example 1: Text Analysis Service');
    console.log('   Cost: $0.05 per request');
    console.log('   Making request...\n');
    
    const analysisResponse = await paymentClient.post(
      `/api/wrapper/${CLIENT_ID}/analyze`,
      {
        text: "The x402 payment platform revolutionizes API monetization by enabling seamless pay-per-use transactions."
      }
    );
    
    console.log('✅ Analysis Result:');
    console.log(JSON.stringify(analysisResponse.data, null, 2));
    console.log('\n💰 Payment Details:');
    console.log('   - Total paid: $0.05');
    console.log('   - Platform fee (20%): $0.01');
    console.log('   - Client receives (80%): $0.04');
    console.log('   - Settlement: Automatic to client wallet\n');
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    
    // Example 2: Data Retrieval Request
    console.log('📊 Example 2: Data Retrieval Service');
    console.log('   Cost: $0.05 per request');
    console.log('   Making request...\n');
    
    const dataResponse = await paymentClient.get(
      `/api/wrapper/${CLIENT_ID}/data/dataset-123`
    );
    
    console.log('✅ Data Retrieved:');
    console.log(JSON.stringify(dataResponse.data, null, 2));
    
    console.log('\n🎯 Transaction Summary:');
    console.log('   - Requests made: 2');
    console.log('   - Total spent: $0.10');
    console.log('   - All payments verified on-chain');
    console.log('   - No API keys or subscriptions needed!\n');
    
  } catch (error) {
    if (error.response?.status === 402) {
      console.log('💳 Payment Required (402)');
      console.log('   The x402 interceptor will automatically handle payment');
      console.log('   Make sure you have:');
      console.log('   - Sufficient USDC balance');
      console.log('   - ETH for gas fees (Base network)');
      console.log('   - Correct private key configured\n');
    } else {
      console.error('❌ Error:', error.response?.data || error.message);
    }
  }
}

// Example: Check multiple services
async function discoverServices() {
  console.log('🔍 Discovering available services...\n');
  
  try {
    const response = await axios.get(`${PLATFORM_URL}/api/clients`);
    const clients = response.data;
    
    console.log(`Found ${clients.length} available services:\n`);
    
    clients.forEach((client, index) => {
      console.log(`${index + 1}. ${client.name}`);
      console.log(`   Type: ${client.serviceType}`);
      console.log(`   Price: $${client.pricing} per request`);
      console.log(`   Description: ${client.description}`);
      console.log(`   Endpoint: ${PLATFORM_URL}${client.wrapperEndpoint}`);
      console.log('');
    });
    
    console.log('💡 Access any service by making requests to their wrapper endpoint');
    console.log('   The x402 payment will be handled automatically!\n');
    
  } catch (error) {
    console.error('Failed to fetch services:', error.message);
  }
}

// Main execution
async function main() {
  console.log(`
╔══════════════════════════════════════════════════╗
║     Jatevo x402 Payment Platform                ║
║         End User Example                        ║
╚══════════════════════════════════════════════════╝
`);
  
  // First, discover available services
  await discoverServices();
  
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  // Then demonstrate usage (if CLIENT_ID is configured)
  if (CLIENT_ID !== 'YOUR_CLIENT_ID_HERE') {
    await demonstrateUsage();
  } else {
    console.log('⚠️  To test actual API calls:');
    console.log('   1. Register a client using register-client.js');
    console.log('   2. Replace CLIENT_ID in this file with the actual ID');
    console.log('   3. Add your private key for payments');
    console.log('   4. Run this script again\n');
  }
}

// Run the example
main().catch(console.error);