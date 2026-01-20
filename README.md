# Crazyflie Clients (Python) – Setup & Test Script Guide

This guide walks you through cloning the Crazyflie Python client, setting up Python, creating a virtual environment, and running a console-based test flight script (`test.py`).

---

## Prerequisites

- Ubuntu / Debian-based Linux (or macOS with Python 3)
- `git`
- `sudo` privileges
- Internet connection
- Crazyflie / LiteWing drone

---

## Step-by-Step Setup

### 1. Clone the Repository

```bash
git clone https://github.com/jobitjoseph/crazyflie-clients-python.git
cd crazyflie-clients-python
````

---

### 2. Update System Packages

```bash
sudo apt update
```

---

### 3. Install Python 3.12 and Required Tools

```bash
sudo apt install -y python3 python3-venv python3-pip
```

Verify Python version is 3.12:

```bash
python3 --version
```

---

### 4. Create a Virtual Environment

Create a virtual environment named `cf`:

```bash
python3 -m venv cf
```

Activate it:

```bash
source cf/bin/activate
```

You should now see `(cf)` in your terminal prompt.

---

### 5. Install the Crazyflie Client (Editable Mode)

From inside the repository directory:

```bash
pip3 install -e .
```

---

### 6. Install `cflib` Explicitly (Recommended)

Even though the editable install usually pulls dependencies, installing `cflib` explicitly helps avoid import or version issues.

```bash
pip install cflib
```

---

### 7. Verify Installation (Optional GUI Test)

Run the Crazyflie client GUI:

```bash
cfclient
```

If the GUI opens, the installation was successful.

---

## Running a Console-Based Flight Script

### 8. Create the Test Script

Create the file:

```bash
cat > test.py
```

Paste the following code, then press **Ctrl+D** to save.

---

## `test.py`

```python
import time
import cflib.crtp
from cflib.crazyflie import Crazyflie

# -----------------------------
# Helper input functions
# -----------------------------
def ask_float(prompt, default):
    val = input(f"{prompt} [{default}]: ").strip()
    return float(val) if val else default

def ask_int(prompt, default):
    val = input(f"{prompt} [{default}]: ").strip()
    return int(val) if val else default


# -----------------------------
# User configuration
# -----------------------------
print("\n=== Section 29 Team 1 Drone Console Config ===")

DRONE_URI = input("Drone URI [udp://192.168.43.42]: ").strip() \
            or "udp://192.168.43.42"

ROLL_TRIM = ask_float("Roll trim", 3)
PITCH_TRIM = ask_float("Pitch trim", -3.6)

FW_PITCH = ask_float("Forward pitch angle", 7)
THRUST_START = ask_int("Initial thrust", 35000)

T_FORWARD = ask_float("Forward duration (s)", 1.5)
T_HOVER = ask_float("Hover duration (s)", 0)
T_BACKWARD = ask_float("Backward duration (s)", 2.5)
T_LAND = ask_float("Landing duration (s)", 1.0)

print("\n=== Starting flight ===\n")

# -----------------------------
# Crazyflie setup
# -----------------------------
cflib.crtp.init_drivers()
cf = Crazyflie(rw_cache=".cache")

def set_point(r, p, y, t, use_trim=True):
    if use_trim:
        r += ROLL_TRIM
        p += PITCH_TRIM
    t = min(60000, max(0, t))
    print(f"Setpoint r={r:.2f}, p={p:.2f}, y={y}, t={t}")
    cf.commander.send_setpoint(r, p, y, t)

# -----------------------------
# Flight sequence
# -----------------------------
try:
    print("Connecting to drone...")
    cf.open_link(DRONE_URI)
    time.sleep(1.0)

    print("Unlocking safety...")
    cf.commander.send_setpoint(0, 0, 0, 0)
    time.sleep(0.1)

    thrust = THRUST_START

    # Forward
    start = time.time()
    while time.time() - start < T_FORWARD:
        set_point(0, FW_PITCH, 0, thrust)
        time.sleep(0.1)

    # Hover
    start = time.time()
    while time.time() - start < T_HOVER:
        set_point(0, 0, 0, thrust)
        time.sleep(0.1)

    # Backward
    start = time.time()
    while time.time() - start < T_BACKWARD:
        set_point(0, -FW_PITCH, 0, thrust)
        time.sleep(0.1)

    # Landing
    start = time.time()
    while time.time() - start < T_LAND:
        set_point(0, 0, 0, thrust, use_trim=False)
        thrust -= 4000
        time.sleep(0.1)

except KeyboardInterrupt:
    print("\n⚠️ Flight interrupted by user")

finally:
    print("Stopping motors")
    cf.commander.send_setpoint(0, 0, 0, 0)
    time.sleep(0.1)
    cf.close_link()
```

---

### 9. Run the Script

```bash
python3 test.py
```

---

### 10. Run the Dashboard

```bash
git clone https://github.com/ABHIGYAN-MOHANTA/teamautopilot/
cd teamautopilot
npm install
npm run dev
```
---

## What This Script Does

1. Connects to the drone
2. Unlocks the safety lock
3. Moves **forward**
4. Optionally **hovers**
5. Moves **backward**
6. **Soft-lands** by gradually reducing thrust
7. Stops motors safely on exit or Ctrl+C


**Happy flying 🚁**




