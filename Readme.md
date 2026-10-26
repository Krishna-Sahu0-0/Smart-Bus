# SmartBus

SmartBus is an intelligent public transportation prototype designed for efficient bus fleet management and streamlined ticketing operations. The system bridges the gap between transit operators and conductors through a real-time data pipeline, integrating GPS telemetry, geofencing, and an electronic point-of-sale (E-POS) ecosystem.

## 🚀 System Overview

The project consists of two primary components:
- **Backend Server**: A robust Node.js/Express engine that acts as the single source of truth for business logic, route management, and vehicle state.
- **Conductor E-POS App**: A React Native mobile application built with Expo, providing conductors with tools for ticketing, pass validation, and fleet communication.

## 🛠 Tech Stack

### Backend
- **Runtime**: Node.js & Express
- **Database**: MongoDB & Mongoose
- **Real-time Communication**: Socket.io
- **Geospatial Analysis**: Turf.js (for geofencing and distance calculations)

### Mobile
- **Framework**: React Native (Expo Managed Workflow)
- **Navigation**: React Navigation
- **State/Storage**: AsyncStorage

## ⚙️ Key Features

### Intelligent Fleet Management
- **Automated Stage Detection**: Uses a 150m geofence to detect bus arrivals at designated stages.
- **Real-time Telemetry**: Monitors vehicle speed and stationary time to automatically detect traffic delays or vehicle breakdowns.
- **Dynamic ETA**: Implements Exponentially Weighted Moving Average (EWMA) for accurate arrival predictions.

### Modern Ticketing Engine
- **Multi-modal Payments**: Support for Cash, UPI, and Card transactions.
- **Digital Pass Validation**: QR code scanning for instant pass verification.
- **Live Occupancy**: Backend-authoritative occupancy tracking to prevent overloading and optimize fleet distribution.

### Operational Safety
- **SOS System**: Dedicated conductor emergency alerts for incident reporting.
- **Vehicle State Management**: Automatic transition to `VEHICLE_DISABLED` state during breakdowns to notify commuters.

## 📂 Project Structure

```text
SmartBus/
├── backend-server/        # API, Database models, and Business Logic
└── conductor-epos-app/    # Mobile application for conductors
```

## 🚦 Getting Started

### Prerequisites
- Node.js (LTS)
- MongoDB
- Expo Go app (for mobile testing)

### Backend Setup
1. Navigate to `backend-server/`
2. Install dependencies: `npm install`
3. Configure your `.env` file with MongoDB URI.
4. Start the server: `npm start` (Runs on port 5000)

### Mobile Setup
1. Navigate to `conductor-epos-app/`
2. Install dependencies: `npm install`
3. Set `EXPO_PUBLIC_API_URL` to your machine's LAN IP.
4. Start the Expo server: `npx expo start`
5. Scan the QR code using the Expo Go app on Android.

## 📈 Roadmap
- [x] Backend Foundation & Fleet Data
- [x] Ticket Engine & Occupancy
- [x] GPS & Geofence Integration
- [x] Telemetry & ETA Logic
- [x] Breakdown & SOS Systems
- [ ] Mobile GPS & Telemetry Integration (In Progress)
- [ ] Full Socket.io Real-time Sync
- [ ] Commuter-facing Application
