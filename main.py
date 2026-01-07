# only use python 3.12 and test cf client first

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
print("\n=== LiteWing Console Config ===")

DRONE_URI = input("Drone URI [udp://192.168.43.42]: ").strip() \
            or "udp://192.168.43.42"

ROLL_TRIM = ask_float("Roll trim", 3)
PITCH_TRIM = ask_float("Pitch trim", -3.6)

FW_PITCH = ask_float("Forward pitch angle", 7)
THRUST_START = ask_int("Initial thrust", 35000)

T_FORWARD = ask_float("Forward duration (s)", 0.8)
T_HOVER = ask_float("Hover duration (s)", 0.9)
T_BACKWARD = ask_float("Backward duration (s)", 1.0)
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
