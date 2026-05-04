# CSV Tree - AI Metadata Generator

AI-powered metadata generator for microstock assets. Generate optimized titles, descriptions, and keywords for your stock photos, vectors, and videos.

## Features

- **Multi-AI Provider Support** - Groq (Llama 3.2 Vision), Google Gemini 2.0 Flash, OpenAI GPT-4o Mini
- **Platform Optimization** - Generate metadata optimized for AdobeStock, Shutterstock, Magnific (freepik), and more
- **CSV Export** - Download generated metadata as CSV files
- **Image to Prompt** - Extract text prompts from images
- **Customizable Settings** - Control title length, keyword count, description length
- **Admin Panel** - User management for administrators
- **Firebase Auth** - Email/password and Google sign-in
- **Dark SaaS UI** - Premium dark theme with responsive design

## Getting Started

### Prerequisites
- Node.js 18+
- Firebase project with Authentication and Firestore enabled

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and configure your Firebase credentials:

```bash
cp .env.example .env
```

### Development

```bash
npm start
```

### Build

```bash
npm run build
```

## Tech Stack

- React 19
- Tailwind CSS 3
- Firebase (Auth + Firestore)
- Lucide React Icons
- React Router v7

## Admin

Admin email: `minhajulofficial.bd@gmail.com`

## License

MIT
