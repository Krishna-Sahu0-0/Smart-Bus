# SmartBus — Intelligent Public Transit Monitoring System

**A Software-Defined Intelligent Transit Framework for Stage-Aware Seat Occupancy, Optical QR Pass Analytics, and Fleet Breakdown Telemetry**

SmartBus is a software-based intelligent transportation system designed to improve public bus services operating on non-reserved regional routes. It combines passenger ticketing events, QR-based bus pass verification, GPS telemetry, geofencing, and real-time communication to provide seat availability estimates, dynamic arrival predictions, traffic alerts, and vehicle breakdown notifications.

The system is designed around regional transit services such as APSRTC Palle Velugu, where passengers frequently board and exit at intermediate village stops and conventional advance seat reservation systems are not suitable.

Rather than relying on additional onboard hardware, SmartBus uses existing Android devices as operational data sources. A conductor-facing application collects ticketing events and location information, a backend processes passenger journeys and vehicle telemetry, and a commuter-facing application displays live service updates.

## Table of Contents

- [Overview](#overview)
- [Problem Statement](#problem-statement)
- [Proposed Solution](#proposed-solution)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Application Modules](#application-modules)
- [Passenger Occupancy Management](#passenger-occupancy-management)
- [Core Algorithms](#core-algorithms)
- [Communication and Data Flow](#communication-and-data-flow)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Installation and Setup](#installation-and-setup)
- [Running the Applications](#running-the-applications)
- [Demonstration Workflow](#demonstration-workflow)
- [Simulation and Data Sources](#simulation-and-data-sources)
- [Performance Evaluation](#performance-evaluation)
- [Security and Reliability](#security-and-reliability)
- [Limitations](#limitations)
- [Future Enhancements](#future-enhancements)
- [Research Contribution](#research-contribution)
- [Contributing](#contributing)
- [License](#license)

## Overview

Passengers travelling on regional bus routes often have limited information about the approaching vehicle. They may not know whether seats are available, how long the bus will take to arrive, whether traffic is causing a delay, or whether the vehicle has experienced a mechanical failure.

SmartBus addresses these problems through a centralized monitoring framework that combines operational events with location-based processing.

The system consists of three primary components:

1. **Conductor E-POS Application:** A staff-facing Android application for ticket issuance, QR bus pass scanning, passenger event recording, GPS telemetry, and emergency incident reporting.
2. **Backend Server:** A centralized processing service responsible for receiving transactions, maintaining passenger journey states, evaluating stage geofences, detecting traffic anomalies, and distributing real-time updates.
3. **Commuter Application:** A public-facing application that displays bus locations, seat availability, estimated arrival times, service conditions, and breakdown alerts.

The project follows a software-first approach to reduce dependence on dedicated passenger-counting hardware.

### Project Objectives

- Estimate seat availability using active passenger ticket and pass records.
- Track buses using GPS coordinates and route-stage information.
- Automatically expire passenger journeys when their destination stages are reached.
- Verify QR-based bus passes and record zero-fare passenger events.
- Estimate arrival times using vehicle speed and traffic conditions.
- Detect prolonged traffic delays and stationary vehicle incidents.
- Notify commuters and depot operators about reported breakdowns.
- Support real-time communication between staff devices, the backend, and commuter clients.
- Explore offline transaction buffering for areas with intermittent network connectivity.

## Problem Statement

Regional and semi-urban bus services operate differently from reservation-based intercity transport.

Passengers may board and exit at multiple intermediate stages, including roadside stops and village shelters. A passenger travelling between two stages occupies a seat only during that portion of the journey. Consequently, seat availability cannot be accurately represented by a fixed departure-time count.

Traditional hardware-based passenger counting systems can introduce additional equipment costs, maintenance requirements, and counting errors. They may also be difficult to deploy across large fleets operating in challenging environmental conditions.

Passengers waiting at intermediate stages face three major information gaps:

- **Seat availability:** Uncertainty about whether the approaching bus has available seats.
- **Arrival prediction:** Limited visibility into delays caused by traffic congestion.
- **Service disruption:** Lack of timely information when a bus breaks down or becomes unavailable.

SmartBus addresses these challenges by converting ticket transactions, QR pass scans, and GPS events into passenger journey states and vehicle service information.

## Proposed Solution

SmartBus implements a stage-aware passenger lifecycle model.

Whenever a passenger boards, the conductor records the journey through a cash ticket, another supported ticket type, or a QR bus pass scan. The backend records the passenger's boarding stage, destination stage, and passenger count.

As the bus travels along its route, GPS telemetry is used to identify arrival at configured route stages. When a destination stage is reached, the corresponding passenger journeys are marked as completed and their occupied seats are released from the active occupancy calculation.

In parallel, the backend processes vehicle speed and location information to identify possible traffic delays and stationary incidents.

The commuter application receives updated vehicle information and presents it through a map interface, seat availability indicators, estimated arrival times, and service alerts.

The framework is designed to operate without requiring dedicated passenger-counting sensors.

**Important:** The project specification describes a proposed architecture and target evaluation benchmarks. Live APSRTC integration, production deployment, and measured performance must be validated independently before being claimed as implemented or operational.

## Key Features

### 1. Conductor E-POS Application

A dedicated staff-facing application designed for use on Android devices.

- PIN-based conductor login.
- Ticket issuance with boarding and destination stage selection.
- Passenger count recording.
- Support for configurable cash, UPI, and card payment categories.
- QR-based bus pass scanning.
- Quick pass-count entry for busy boarding stages.
- GPS location reporting.
- Emergency SOS reporting.
- Real-time communication with the backend.
- Proposed offline-first transaction buffering using SQLite.

The interface is intended to use large touch targets and high-contrast elements suitable for use inside moving vehicles.

### 2. QR Bus Pass Verification

The QR module supports the proposed digital bus pass workflow for student, senior citizen, and monthly commuter categories.

The intended workflow is:

1. Scan a passenger's QR code using the device camera.
2. Decode the pass identifier and associated information.
3. Validate the pass against trusted records or the configured validation service.
4. Record a zero-fare passenger journey.
5. Update active occupancy.
6. Release the associated seat when the passenger's destination stage is reached.

The design also includes a one-tap pass counter to reduce the time required to record multiple pass holders.

Actual pass authentication requires a defined credential format, trusted verification logic, and appropriate server-side validation.

### 3. Stage-Aware Seat Occupancy

SmartBus calculates active passenger occupancy using ticket and pass records rather than relying exclusively on physical counting sensors.

Passenger journeys are associated with origin and destination stages. When a destination stage is reached, the relevant journeys are expired and their occupied seats are released.

This allows seat availability to change throughout the route instead of remaining fixed after departure.

### 4. GPS Tracking and Geofencing

Vehicle GPS coordinates are compared with the configured coordinates of route stages.

The proposed geofence radius is **150 metres**.

When the vehicle enters a stage's geofence, the backend evaluates the associated passenger journeys and updates their lifecycle states.

Geofence processing is also used as a foundation for stage-aware ETA calculations and downstream occupancy updates.

### 5. Traffic Delay Detection

The backend monitors vehicle speed and location over time.

The proposed detection rule flags a potential traffic delay when:

- Vehicle speed remains below 5 km/h.
- The condition persists for more than five minutes.
- The vehicle is outside designated stage geofences.

An Exponentially Weighted Moving Average (EWMA) is used to smooth speed measurements and support dynamic arrival-time estimation.

### 6. Mechanical Breakdown Reporting

The conductor application provides an emergency reporting interface for incidents such as:

- Tyre puncture.
- Mechanical breakdown.
- Engine overheating.
- Road accident.

A reported incident is transmitted to the backend with the vehicle identifier, incident category, location, timestamp, and service status.

The proposed system can then mark the vehicle as disabled, notify commuters, suppress misleading arrival predictions, and alert depot operators.

A stationary vehicle timeout is also proposed for detecting possible incidents when the bus remains stationary outside designated stages for more than 15 minutes without conductor input.

Stationary timeout detection indicates a potential incident; it does not independently establish that a mechanical breakdown has occurred.

### 7. Real-Time Commuter Application

The commuter application is designed to provide:

- Live bus locations.
- Interactive map markers.
- Route information.
- Estimated arrival times.
- Current seat availability.
- Telugu and English status labels.
- Traffic delay notifications.
- Breakdown alerts and replacement-service information when available.

The application is intended to be accessible without requiring passengers to create an account.

### 8. Depot Operations Dashboard

The proposed administrative dashboard provides fleet monitoring and operational visibility.

Planned capabilities include:

- Fleet status monitoring.
- Breakdown and incident alerts.
- Route-level passenger load analysis.
- Student pass ridership analytics.
- E-POS synchronization health.
- Replacement vehicle coordination.

The dashboard is an architectural component of the project. Its actual implementation depends on the available frontend and backend modules.

### 9. Offline-First Transaction Handling

Rural routes may pass through areas with intermittent cellular connectivity.

The proposed offline workflow stores pending ticket transactions locally using SQLite and synchronizes them when connectivity returns.

A reliable implementation must also handle duplicate submissions, transaction ordering, synchronization failures, and conflicts between local and server-side state.

## Technology Stack

The following stack is specified in the project architecture. Individual technologies should be listed as implemented only after they have been integrated and tested in the codebase.

| Layer | Technology | Purpose |
|---|---|---|
| Development environment | Visual Studio Code | Application development and debugging |
| Mobile framework | React Native | Cross-platform mobile application development |
| Development platform | Expo | Managed React Native development workflow |
| Application language | JavaScript | Application logic and UI components |
| Backend runtime | Node.js | Server-side JavaScript execution |
| Backend framework | Express.js | HTTP API and backend route handling |
| Real-time communication | Socket.IO | Bidirectional real-time event communication |
| Local transaction storage | SQLite | Offline transaction buffering |
| Device location | GPS and foreground location services | Vehicle position and movement telemetry |
| QR scanning | Device camera and QR decoding library | Bus pass scanning and decoding |
| Geospatial database | PostgreSQL with PostGIS | Spatial queries and stage geofence management |
| Data exchange | HTTPS and JSON | API requests and structured payloads |
| Real-time transport | WebSockets through Socket.IO | Live telemetry and incident updates |
| Mapping | Map rendering library compatible with Expo | Vehicle markers and route visualization |
| Build and packaging | EAS Build | Remote Android application builds |
| Public transit data | GTFS and GTFS-Realtime-compatible data structures | Route information and real-time transit updates |
| Spatial data sources | OpenStreetMap and suitable open transit datasets | Route and stage geometry, subject to data availability |

### Important Implementation Notes

- **React Native and Expo:** Used for the proposed conductor and commuter applications.
- **Node.js, Express.js, and Socket.IO:** Form the proposed backend and real-time communication layer.
- **PostgreSQL and PostGIS:** Support the proposed persistent geospatial stage and route model. The actual database configuration must be verified.
- **SQLite:** Supports the planned local transaction queue. Offline synchronization must be implemented and tested separately.
- **GTFS-Realtime:** Defines transit-oriented vehicle positions, trip updates, occupancy information, and service alerts. Actual GTFS-Realtime protocol compliance requires the appropriate feed schemas, serialization, and validation.
- **Mapping and QR scanning:** The exact library and version must be documented after the corresponding package has been selected and integrated.
- **Expo EAS Build:** Supports remote application packaging and avoids the need to run a full Android build locally.

The project specification recommends using VS Code and physical Android devices with Expo Go to reduce the memory overhead associated with Android Studio and local emulators.

## System Architecture

SmartBus follows a modular architecture in which staff devices generate operational events, the backend maintains the system state, and commuter devices consume real-time updates.

```text
                  CONDUCTOR DEVICE
                 React Native + Expo
                         |
          +--------------+--------------+
          |              |              |
       Tickets         QR Pass       GPS / SOS
          |              |              |
          +--------------+--------------+
                         |
                    HTTPS / JSON
                  Socket.IO Events
                         |
                         v
                 BACKEND SERVER
                 Node.js + Express
                         |
          +--------------+--------------+
          |              |              |
     E-POS APIs      Telemetry       Socket.IO
                     Processor       Broadcasts
          |              |              |
          +--------------+--------------+
                         |
                         v
                DATA AND STATE LAYER
              PostgreSQL + PostGIS
              SQLite on staff device
                         |
          +--------------+--------------+
          |              |              |
    Occupancy       Geofencing       ETA / Incident
    Lifecycle        Engine            Processing
          |              |              |
          +--------------+--------------+
                         |
                         v
                 REAL-TIME UPDATES
                         |
              +----------+----------+
              |                     |
              v                     v
        COMMUTER APP          DEPOT DASHBOARD
        React Native          Administrative Web
        / Expo                Interface
```

*The diagram represents the intended logical architecture. The actual deployment may differ depending on the implemented modules and database configuration.*

### Architecture Responsibilities

**Conductor application**
- Captures ticket and pass events.
- Reports vehicle location.
- Sends emergency incident information.
- Maintains pending transactions when offline, if the local queue is implemented.

**Backend**
- Validates incoming events.
- Processes ticket and pass transactions.
- Maintains active passenger journeys.
- Evaluates stage geofences.
- Calculates occupancy and ETA.
- Detects traffic anomalies.
- Broadcasts service updates.

**Data layer**
- Stores routes, stages, vehicle records, and passenger journey information.
- Supports geospatial stage queries.
- Persists transaction and incident history where configured.

**Commuter application**
- Displays vehicle location and service information.
- Presents seat availability and arrival estimates.
- Receives traffic and breakdown alerts.

**Depot dashboard**
- Provides an administrative view of fleet activity and reported incidents, when implemented.

## Application Modules

### Conductor E-POS Application

The staff application is designed around the following screens and services.

| Module | Responsibility |
|---|---|
| `LoginScreen.js` | Conductor PIN authentication interface |
| `TicketingScreen.js` | Ticket issuance, stage selection, and passenger count entry |
| `QRScannerScreen.js` | Camera-based bus pass scanning |
| `SOSModal.js` | Emergency incident reporting |
| `locationService.js` | Foreground GPS location collection |
| `socketService.js` | Real-time connection to the backend |

### Commuter Application

The public-facing application contains the following proposed components.

| Module | Responsibility |
|---|---|
| `LiveMapScreen.js` | Interactive map with bus markers and route visualization |
| `StatusCard.js` | Seat availability, ETA, and service status presentation |
| `socketService.js` | Receives occupancy updates and incident alerts |

### Backend Application

The backend contains the proposed service and processing components.

| Module | Responsibility |
|---|---|
| `server.js` | Server initialization, Socket.IO setup, and request handling |
| `eposController.js` | Ticket transactions, pass scans, and SOS event ingestion |
| `telemetryController.js` | GPS processing, geofence evaluation, and speed anomaly detection |
| `stages.json` | Configured stage identifiers and geographic coordinates |

These filenames describe the architecture in the project specification. Update this section if the actual repository uses different names or has additional modules.

## Passenger Occupancy Management

SmartBus calculates seat availability using the active passenger journeys recorded by the backend.

Let:

- \(C_{\text{total}}\) represent the registered seating capacity of the bus.
- \(P_i\) represent the passenger count associated with journey \(i\).
- \(S_{\text{origin},i}\) represent the origin stage of journey \(i\).
- \(S_{\text{destination},i}\) represent the destination stage of journey \(i\).
- \(S_{\text{current}}\) represent the current route stage.

A passenger journey is considered active when:

\[
S_{\text{origin},i} \leq S_{\text{current}}
< S_{\text{destination},i}
\]

The active occupancy is:

\[
N_{\text{active}} =
\sum_{i \in \text{ActiveTickets}} P_i
\]

Available capacity is calculated as:

\[
N_{\text{available}} =
C_{\text{total}} - N_{\text{active}}
\]

For example, consider a bus with 40 registered seats and 23 active passengers.

\[
N_{\text{available}} = 40 - 23 = 17
\]

The system can therefore report 17 available seats, assuming the passenger records are accurate and the registered capacity represents the seating inventory being displayed.

### Passenger Lifecycle

```text
Passenger Boards
       |
       v
Ticket Issued / QR Pass Scanned
       |
       v
Journey Recorded as ACTIVE
       |
       v
Occupancy Recalculated
       |
       v
Bus Reaches Destination Stage
       |
       v
Journey Marked as EXPIRED
       |
       v
Occupied Seats Released
       |
       v
Availability Updated
```

This lifecycle-based approach reduces dependence on cumulative door-counter measurements.

It does not independently detect passengers who board without being recorded, incorrect passenger counts, or missed destination-stage events. Those conditions require validation, reconciliation, and operational safeguards.

## Core Algorithms

### 1. GPS-Based Stage Geofencing

The Haversine formula estimates the great-circle distance between two geographic coordinates.

For vehicle coordinates \((\phi_1,\lambda_1)\) and stage coordinates \((\phi_2,\lambda_2)\):

\[
a =
\sin^2\left(\frac{\Delta\phi}{2}\right)
+
\cos(\phi_1)\cos(\phi_2)
\sin^2\left(\frac{\Delta\lambda}{2}\right)
\]

\[
c = 2\operatorname{atan2}
\left(\sqrt{a},\sqrt{1-a}\right)
\]

\[
d = R \cdot c
\]

Where:

- \(R\) is the Earth's mean radius, approximately 6,371 km.
- \(d\) is the estimated distance between the vehicle and stage.
- Angular coordinates are expressed in radians.

A stage arrival is detected when:

\[
d \leq 150\text{ metres}
\]

The implementation should account for GPS inaccuracies, repeated geofence events, and stage ordering to avoid expiring journeys multiple times.

### 2. Traffic Delay Detection

The proposed traffic anomaly rule is:

\[
\text{TrafficDelay} =
\begin{cases}
\text{TRUE}, &
v_{\text{inst}} < 5\text{ km/h}
\\
& \text{for more than 5 minutes outside a stage geofence}\\
\text{FALSE}, & \text{otherwise}
\end{cases}
\]

The backend evaluates speed and location observations over time.

The purpose is to identify possible congestion and communicate delays to commuters. The rule should be calibrated against real operating conditions because traffic queues, roadworks, and GPS inaccuracies can produce similar patterns.

### 3. EWMA-Based Speed Smoothing

The Exponentially Weighted Moving Average smooths short-term variations in observed vehicle speed.

\[
V_{\text{EWMA}}(t) =
\gamma V_{\text{inst}}(t)
+
(1-\gamma)V_{\text{EWMA}}(t-1)
\]

Where:

- \(V_{\text{inst}}(t)\) is the latest observed speed.
- \(V_{\text{EWMA}}(t-1)\) is the previous smoothed speed.
- \(\gamma\) is a smoothing factor between 0 and 1.

A larger value of \(\gamma\) gives more weight to recent observations, while a smaller value produces greater smoothing.

### 4. Dynamic ETA Estimation

The proposed ETA model combines remaining travel distance, smoothed speed, expected boarding dwell times, and traffic delays.

\[
\text{ETA} =
\frac{D_{\text{remaining}}}{V_{\text{EWMA}}}
+
\sum_{j=1}^{M}
\left(T_{\text{base}}+\delta N_{\text{boarding},j}\right)
+
T_{\text{traffic delay}}
\]

Where:

- \(D_{\text{remaining}}\) is the remaining route distance.
- \(V_{\text{EWMA}}\) is the estimated average speed.
- \(T_{\text{base}}\) is the expected base dwell time at a stop.
- \(\delta\) is the estimated additional boarding time per passenger.
- \(N_{\text{boarding},j}\) is the expected boarding count at stop \(j\).
- \(M\) is the number of remaining intermediate stops.
- \(T_{\text{traffic delay}}\) represents additional delay.

The distance-to-speed calculation produces time in hours when distance is measured in kilometres and speed in kilometres per hour. The resulting ETA must be converted to minutes when presented in the application.

A practical implementation must also handle zero or unreliable speed estimates, route deviations, and missing telemetry.

## Communication and Data Flow

SmartBus uses structured event payloads to communicate between the conductor application, backend, and commuter application.

### Ticket and QR Pass Event

The conductor application sends a ticket event to the backend over HTTPS using JSON.

Example:

```json
{
  "bus_id": "AP11Z1234",
  "route_id": "R-VJA-GNT-01",
  "ticket_id": "T-20260926-0042",
  "ticket_type": "STUDENT_QR_PASS",
  "pass_id": "PASS-VJA-88492",
  "fare_charged": 0.0,
  "from_stage": "Stage_02_Mangalagiri",
  "to_stage": "Stage_06_GunturBusStand",
  "passenger_count": 1,
  "timestamp": 1790431200
}
```

This payload illustrates the proposed schema. Production implementations should validate the identifiers, passenger count, journey stages, and timestamp.

### Breakdown SOS Event

Example:

```json
{
  "bus_id": "AP11Z1234",
  "route_id": "R-VJA-GNT-01",
  "alert_type": "MECHANICAL_BREAKDOWN",
  "incident_cause": "TYRE_PUNCTURE",
  "latitude": 16.438210,
  "longitude": 80.560120,
  "timestamp": 1790431500,
  "status": "VEHICLE_DISABLED"
}
```

The backend uses the incident information to update the vehicle's service state and notify connected clients.

### Telemetry and Occupancy Update

Example:

```json
{
  "bus_id": "AP11Z1234",
  "route_name": "Vijayawada - Guntur (Palle Velugu)",
  "latitude": 16.442100,
  "longitude": 80.558300,
  "speed_kmh": 32.4,
  "seats_available": 18,
  "occupancy_badge": "MANY_SEATS_AVAILABLE",
  "badge_telugu": "మంచి సీట్లు ఉన్నాయి",
  "service_status": "OPERATIONAL",
  "eta_minutes": 8
}
```

The commuter application uses the update to refresh vehicle information and display the appropriate service indicators.

These examples are illustrative schemas, not evidence of a deployed API. The final implementation should define validation rules, error responses, event names, and authentication requirements.

## Seat Availability and Service Indicators

The proposed commuter interface uses the following status categories.

| Status | Condition | Display |
|---|---|---|
| Green | More than 15 seats available | Manchi Seetlu Unnayi — మంచి సీట్లు ఉన్నాయి |
| Yellow | 1–14 seats available | Koddiga Seetlu Unnayi — కొద్దిగా సీట్లు ఉన్నాయి |
| Red | No seats available | Nilabade Sthalam Matrame — నిలబడే స్థలం మాత్రమే |
| Orange | Traffic delay detected | Traffic Aalyasyam — ట్రాఫిక్ ఆలస్యం |
| Breakdown alert | Vehicle reported disabled | Bus Nilichipoyindi — బస్సు నిలిచిపోయింది |

The application should distinguish seat availability from service status. For example, a bus may have available seats but still be delayed or disabled.

If the bus's telemetry becomes stale, the interface should indicate that the displayed information may be outdated rather than presenting old data as current.

## Project Structure

The following directory structure represents the intended project organization.

```text
smartbus-project/
|
|-- backend-server/
|   |-- package.json
|   |-- server.js
|   |
|   |-- config/
|   |   `-- stages.json
|   |
|   |-- controllers/
|       |-- eposController.js
|       `-- telemetryController.js
|
|-- conductor-epos-app/
|   |-- package.json
|   |-- app.json
|   |-- App.js
|   |
|   `-- src/
|       |-- screens/
|       |   |-- LoginScreen.js
|       |   |-- TicketingScreen.js
|       |   |-- QRScannerScreen.js
|       |   `-- SOSModal.js
|       |
|       `-- services/
|           |-- locationService.js
|           `-- socketService.js
|
|-- commuter-user-app/
|   |-- package.json
|   |-- app.json
|   |-- App.js
|   |
|   `-- src/
|       |-- screens/
|       |   |-- LiveMapScreen.js
|       |   `-- StatusCard.js
|       |
|       `-- services/
|           `-- socketService.js
|
`-- README.md
```

Additional files may be required for database configuration, environment variables, API validation, authentication, testing, and deployment.

## Prerequisites

The proposed development environment is intended for a laptop with 8 GB RAM.

Install or configure the following tools:

- Visual Studio Code.
- Node.js and npm.
- Expo CLI through the supported Expo tooling workflow.
- Expo Go on a compatible physical Android device.
- A modern web browser for web-preview testing, where supported.
- Git for source control.
- A PostgreSQL instance with PostGIS, if the spatial database integration has been implemented.
- An Expo account and EAS CLI for remote Android builds.

Android Studio and a local Android emulator are not required for the recommended Expo Go workflow.

### Hardware Recommendations

- A laptop with 8 GB RAM or more.
- One Android phone for the conductor application.
- A second phone or browser for the commuter application.
- An internet connection for initial package installation and remote server access.
- GPS permissions enabled on the conductor device for location-based testing.

The applications can be tested on a single device during initial development, but two separate clients make real-time demonstrations easier to observe.

## Installation and Setup

The following instructions assume that the repository follows the directory structure described above and that the corresponding source files exist.

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd smartbus-project
```

Replace `<YOUR_GITHUB_REPOSITORY_URL>` with the repository's actual Git URL.

### 2. Configure the Backend

Open a terminal in the backend directory:

```bash
cd backend-server
npm install
```

Copy the example environment file and configure a MongoDB URI, a random `JWT_SECRET` with at least 32 characters, and the token expiry:

```env
MONGODB_URI=<YOUR_MONGODB_CONNECTION_STRING>
JWT_SECRET=<RANDOM_SECRET_AT_LEAST_32_CHARACTERS>
JWT_ACCESS_TOKEN_EXPIRES_IN=15m
```

Set `SEED_CONDUCTOR_STAFF_ID`, `SEED_CONDUCTOR_NAME`, and `SEED_CONDUCTOR_PIN` only when preparing a disposable demo database. The seed script clears and recreates demo data; do not run it against production data.

Do not commit database credentials, API secrets, or private authentication keys to GitHub.

For databases containing legacy plaintext user PINs, back up the database and run `npm run migrate:user-pins` once before starting the authenticated service. This hashes each legacy PIN and removes its plaintext field; login only accepts hashed PIN records.

### 3. Start the Backend

```bash
npm start
```

If the backend does not define a `start` script, use the command configured in its `package.json`.

For example, a development server may use:

```bash
npm run dev
```

The backend should expose the configured HTTP API and Socket.IO connection before the mobile clients attempt to connect.

### 4. Configure the Conductor Application

Open another terminal:

```bash
cd conductor-epos-app
npm install
```

Configure the backend address used by the application.

When testing on a physical phone, `localhost` usually refers to the phone itself, not the laptop running the backend. Use the laptop's reachable local-network IP address or a properly configured remote backend URL.

For example, the backend address may be configured as:

```text
http://192.168.1.10:3000
```

Replace the example address with the actual address of the development machine. Ensure both devices can communicate over the network and that the server accepts connections on the relevant interface.

### 5. Configure the Commuter Application

Open another terminal:

```bash
cd commuter-user-app
npm install
```

Configure its API and Socket.IO endpoints to point to the same backend environment used by the conductor application.

Both clients must connect to the same backend instance to demonstrate synchronized updates.

### 6. Configure Route Stages

Add the route stages and their geographic coordinates to the configured stage data source.

For a file-based configuration, the project specification proposes:

```text
backend-server/config/stages.json
```

Each stage should have a stable identifier, a display name, a route association, and valid geographic coordinates.

Use verified coordinates from appropriate open datasets or field measurements. Do not use the illustrative sample coordinates as production route data.

### 7. Configure Permissions

The conductor application may require:

- Camera permission for QR scanning.
- Foreground location permission for GPS tracking.
- Network access for backend communication.

Background location permissions may require additional configuration if continuous tracking is needed when the application is not in the foreground.

Only request permissions necessary for the implemented functionality.

## Running the Applications

### Start the Backend

From `backend-server`:

```bash
npm start
```

Confirm that the backend starts successfully and that the configured port is reachable.

### Run the Conductor Application

From `conductor-epos-app`:

```bash
npx expo start
```

Scan the displayed QR code using Expo Go on the Android phone.

### Run the Commuter Application

From `commuter-user-app`:

```bash
npx expo start
```

Scan the QR code using another device, or use the supported web-preview option.

For a browser preview, press `w` in the Expo terminal when the selected dependencies and application configuration support web execution.

### Build an Android APK

After configuring the EAS project and build profile, an installable Android APK can be generated using Expo's remote build infrastructure.

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build -p android --profile preview
```

The `preview` profile must be configured in `eas.json` to produce an installable APK. Build configuration and platform-specific dependencies may require additional adjustments.

A successful remote build produces an artifact that can be installed on a compatible Android device.

## Demonstration Workflow

The following workflow illustrates how the major system components are expected to interact during a project demonstration.

### Step 1: Initialize the Commuter Application

Open the commuter application and select a configured route.

Display the bus marker, route information, estimated arrival time, and initial seat availability.

### Step 2: Record Passenger Journeys

Open the conductor application and issue two test tickets with defined origin and destination stages.

Scan a test QR pass or record a pass through the configured pass-entry workflow.

The backend should receive the events and recalculate active occupancy.

### Step 3: Verify Real-Time Updates

Confirm that the commuter application receives the updated seat availability without requiring a manual refresh.

The displayed value should correspond to the active passenger records maintained by the backend.

### Step 4: Simulate a Stage Arrival

Move the test vehicle location into a configured destination-stage geofence or use a controlled location simulator.

Verify that the backend identifies the stage event and expires only the passenger journeys whose destinations have been reached.

Confirm that occupancy and available seating are recalculated.

### Step 5: Test Traffic Detection

Provide a sequence of low-speed GPS observations outside a stage geofence.

Maintain the simulated condition beyond the configured threshold and verify that the backend flags a traffic delay.

Confirm that the commuter interface displays the corresponding alert and updates the ETA when the feature is implemented.

### Step 6: Test Breakdown Reporting

Open the conductor application's SOS interface and select an incident category, such as tyre puncture.

Verify that the backend records the incident and updates the vehicle's service status.

Confirm that the commuter application displays a breakdown alert.

Replacement vehicle information should be displayed only when a replacement has actually been assigned or is explicitly simulated.

### Step 7: Test Network Interruption

If offline buffering is implemented, temporarily disconnect the conductor device from the network and create test transactions.

Restore connectivity and verify that pending transactions synchronize without duplication or loss.

This step is optional until the local transaction queue and synchronization mechanism are available.

## Simulation and Data Sources

Access to private APSRTC production systems, live vehicle telemetry, and operational ticketing databases requires appropriate authorization.

For academic evaluation, SmartBus can use a controlled simulation environment that reproduces the relevant operational events without claiming access to private production systems.

### Proposed Simulation Setup

- **Conductor device:** An Android phone running the conductor application.
- **Vehicle telemetry:** The phone's GPS sensor or a controlled location simulator.
- **Ticket events:** Test cash tickets and QR pass records generated through the application.
- **Route information:** Configured stage coordinates and route geometry from appropriate open datasets.
- **Backend:** A locally hosted or remotely deployed development server.
- **Commuter device:** A second phone or browser connected to the same backend.

OpenStreetMap data and suitable open transit datasets can support route and stage configuration, subject to data availability and licensing requirements.

### Hardware-Proxy Demonstration

The conductor device acts as a software proxy for the operational functions that would otherwise be provided by a dedicated vehicle tracking unit and electronic ticketing terminal.

The backend processes the generated transactions and GPS events, while the commuter client displays the resulting state changes.

This approach allows the project to demonstrate the core algorithms and event flows without requiring physical passenger-counting sensors or access to the production transit network.

**Simulation results must be identified as simulation results.** They should not be presented as live fleet statistics or official APSRTC performance data.

## Performance Evaluation

The project specification identifies the following target benchmarks.

| Metric | Target stated in the specification |
|---|---|
| QR pass decoding latency | 186 ms average |
| PostGIS geofence evaluation | Less than 45 ms server query time |
| GTFS-Realtime Protobuf payload reduction | 68% compared with JSON |
| Offline transaction recovery | 100 queued transactions synchronized within 1.2 seconds |
| Emergency SOS notification latency | Less than 1.8 seconds from E-POS action to commuter display |

These figures are **targets or reported benchmark values in the supplied specification, not independently verified results of this repository**.

A reproducible evaluation should document the test environment, dataset, number of trials, network conditions, and measurement method.

Recommended metrics include:

- QR decoding latency.
- Geofence query latency.
- End-to-end event propagation latency.
- ETA prediction error.
- Transaction synchronization success rate.
- Duplicate transaction rate.
- Seat occupancy consistency.
- Traffic detection precision and false-positive rate.
- Breakdown alert delivery latency.
- CPU and memory usage on the backend and mobile devices.

Performance comparisons should use the same test inputs and conditions wherever possible.

## Security and Reliability

SmartBus processes location data, passenger journey records, and operational incident information. These data require appropriate validation and access control.

The following safeguards are recommended for a production-oriented implementation.

### Authentication and Authorization

- Conductor login uses `POST /api/auth/login` with a staff ID and PIN. The backend stores bcrypt PIN hashes and issues short-lived, signed JWTs; configure `JWT_SECRET` and `JWT_ACCESS_TOKEN_EXPIRES_IN` in the backend environment.
- The E-POS app stores its token in Expo SecureStore and sends it as a bearer token for ticket creation, pass scanning/counting, GPS telemetry, and SOS writes. Logout removes the stored session.
- Those conductor writes require an active authenticated `CONDUCTOR`; incident resolution requires `DEPOT_ADMIN`. The backend resolves the active user and role from the token subject, not request-body identity fields.
- Bus, route, stage, occupancy, ETA, telemetry, and incident read endpoints remain public for commuter clients.
- Run `npm run migrate:user-pins` after backing up any database that still has legacy plaintext PINs. New demo seed users receive bcrypt hashes; the demo PIN must be supplied through `SEED_CONDUCTOR_PIN`, never committed to source control.

### QR Pass Validation

- Validate pass records against a trusted data source.
- Reject invalid, expired, or revoked passes.
- Prevent duplicate scans from creating unintended passenger records.
- Avoid treating possession of an easily copied QR code as sufficient proof of authenticity.

### API and Transaction Integrity

- Validate all request payloads.
- Use transaction identifiers and idempotency controls to prevent duplicate ticket creation.
- Apply rate limiting where appropriate.
- Use HTTPS for production API communication.
- Handle malformed, delayed, and out-of-order events.

### Location and Telemetry

- Validate geographic coordinates and timestamps.
- Reject implausible telemetry where appropriate.
- Track the freshness of the most recent location update.
- Distinguish missing telemetry from a stationary vehicle.
- Apply safeguards against repeated or stale geofence events.

### Offline Synchronization

- Persist pending transactions until they are acknowledged by the backend.
- Use unique event identifiers.
- Retry failed synchronization safely.
- Prevent repeated submissions from changing occupancy more than once.
- Define a reconciliation strategy for conflicting or delayed events.

### Privacy

- Collect only the information necessary for transit operations.
- Avoid exposing passenger-identifying information in public telemetry.
- Protect sensitive incident and operational records.
- Define appropriate retention and deletion policies.

These safeguards are design recommendations and should not be interpreted as proof that every control is already implemented.

## Limitations

The current project design has several practical limitations that must be considered.

1. **Dependence on ticket records:** Occupancy accuracy depends on recording passenger journeys correctly. Unrecorded boarding and incorrect passenger counts can produce inaccurate estimates.

2. **GPS accuracy:** Urban buildings, poor satellite visibility, and device limitations can affect location estimates and stage detection.

3. **Stage ordering:** Automatic journey expiration assumes correctly configured route stages and valid origin-destination relationships.

4. **Traffic classification:** Low vehicle speed does not always indicate congestion. Stops, roadworks, traffic signals, and GPS errors can produce similar observations.

5. **Breakdown detection:** A stationary vehicle is not necessarily broken down. Automated incident detection requires additional context and should not replace explicit SOS reporting.

6. **Network availability:** Real-time updates depend on communication between devices and the backend. Offline operation requires a tested synchronization strategy.

7. **Production integration:** Access to official APSRTC ticketing systems, vehicle tracking systems, and depot infrastructure requires authorization and appropriate integration interfaces.

8. **Seat availability semantics:** A calculation based on passenger count and registered seating capacity does not independently verify physical seat conditions or whether passengers are standing.

9. **Benchmark validation:** The performance targets listed in the specification require reproducible testing before they can be reported as achieved results.

10. **Dashboard implementation:** Administrative analytics and replacement vehicle coordination depend on the availability of the relevant backend services and dashboard components.

## Future Enhancements

Potential improvements include:

- Integrating authorized transit fleet telemetry and ticketing APIs.
- Implementing persistent passenger journey storage with PostgreSQL.
- Improving geofence reliability through route-aware spatial processing.
- Adding more robust ETA prediction using historical travel times and route-specific traffic patterns.
- Implementing authenticated and revocable digital bus passes.
- Adding transaction reconciliation and duplicate-event protection.
- Completing the depot operations dashboard.
- Implementing validated GTFS-Realtime feeds for supported transit clients.
- Adding push notifications for significant delays and breakdowns.
- Supporting multi-route fleet monitoring.
- Evaluating predictive maintenance signals from authorized vehicle telemetry.
- Measuring system performance under realistic network and fleet-load conditions.
- Adding automated unit, integration, and end-to-end tests.

## Research Contribution

The central research direction of SmartBus is a software-defined approach to passenger occupancy estimation and fleet monitoring for non-reserved regional transit.

Its proposed contribution is the integration of:

- Passenger journey lifecycle management.
- QR-based pass transaction recording.
- GPS-based stage geofencing.
- Real-time occupancy updates.
- Speed-based traffic anomaly detection.
- Dynamic ETA estimation.
- Conductor-initiated breakdown alerts.

The approach explores how existing mobile devices and operational data can support intelligent transit functions without requiring dedicated passenger-counting sensors.

The framework is particularly relevant to regional routes where passenger journeys span multiple intermediate stages and where access to centralized reservation infrastructure may be limited.

Any claims of reduced deployment cost, improved accuracy, or superior performance should be supported by an appropriate baseline comparison and experimental evaluation.

## Contributing

Contributions that improve the reliability, maintainability, and usability of SmartBus are welcome.

Suggested areas for contribution include:

- Backend API development.
- Passenger lifecycle and occupancy algorithms.
- Geospatial processing.
- Mobile interface improvements.
- QR pass validation.
- Real-time communication.
- Automated testing.
- Documentation and deployment configuration.

For proposed changes:

1. Create a feature branch.
2. Keep changes focused on a specific requirement.
3. Test the affected functionality.
4. Update the documentation when behavior or configuration changes.
5. Submit a pull request describing the changes and test results.

## License

No license has been specified for this project yet.

Before publishing the repository for public reuse, select an appropriate open-source license and add a `LICENSE` file. If no license is provided, others generally do not receive an explicit license to reuse, modify, or redistribute the project's copyrighted code.

---

**SmartBus — Making Regional Public Transit More Predictable Through Software, Spatial Intelligence, and Real-Time Telemetry.**