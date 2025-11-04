#!/bin/bash

echo "╔══════════════════════════════════════════════════╗"
echo "║   Jatevo x402 Payment Platform - Quick Start    ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js first."
    exit 1
fi

echo "📦 Installing dependencies..."
cd backend
npm install

echo ""
echo "🔧 Setting up environment..."
if [ ! -f .env ]; then
    cp .env.example .env
    echo "✅ Created .env file from template"
    echo "⚠️  Please edit backend/.env with your configuration:"
    echo "   - DATABASE_URL"
    echo "   - PLATFORM_WALLET_ADDRESS" 
    echo "   - Network RPC URLs"
else
    echo "✅ .env file already exists"
fi

echo ""
echo "📊 Next Steps:"
echo "1. Configure your .env file with:"
echo "   - PostgreSQL database URL"
echo "   - Platform wallet address for receiving payments"
echo "   - Private keys for settlement transactions"
echo ""
echo "2. Set up the database:"
echo "   cd backend && npm run db:push"
echo ""
echo "3. Start the platform backend:"
echo "   cd backend && npm run dev"
echo ""
echo "4. Register a client API:"
echo "   node examples/register-client.js"
echo ""
echo "5. Start the demo client API:"
echo "   node examples/demo-client.js"
echo ""
echo "6. Test as an end user:"
echo "   node examples/end-user-example.js"
echo ""
echo "📚 Documentation: See README.md for detailed information"
echo "💰 Platform fee: 20% | Client share: 80%"
echo "🔗 Supported networks: Base, Solana"
echo ""
echo "Ready to monetize APIs with x402 payments! 🚀"