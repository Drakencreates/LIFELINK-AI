"""
UCI Blood Transfusion Service Center Dataset Ingestion Module.

Preserves raw dataset in data/raw/blood_transfusion.csv without modification.
Computes SHA-256 hash and records provenance metadata.
"""

import os
import hashlib
import json
import urllib.request
import pandas as pd

RAW_DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "raw"))
RAW_FILE_PATH = os.path.join(RAW_DATA_DIR, "blood_transfusion.csv")
METADATA_FILE_PATH = os.path.join(RAW_DATA_DIR, "uci_metadata.json")

PRIMARY_URL = "https://archive.ics.uci.edu/ml/machine-learning-databases/blood-transfusion/transfusion.data"
BACKUP_URL = "https://raw.githubusercontent.com/jbrownlee/Datasets/master/transfusion.data"

EXPECTED_COLUMNS = [
    "Recency (months)",
    "Frequency (times)",
    "Monetary (c.c. blood)",
    "Time (months)",
    "whether he/she donated blood in March 2007"
]

def calculate_sha256(filepath: str) -> str:
    sha256 = hashlib.sha256()
    with open(filepath, "rb") as f:
        for chunk in iter(lambda: f.read(4096), b""):
            sha256.update(chunk)
    return sha256.hexdigest()

def download_dataset() -> str:
    os.makedirs(RAW_DATA_DIR, exist_ok=True)
    
    # Try downloading from primary, then backup
    downloaded = False
    for url in [PRIMARY_URL, BACKUP_URL]:
        try:
            print(f"[UCI Ingest] Attempting download from: {url}")
            req = urllib.request.Request(
                url, 
                headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
            )
            with urllib.request.urlopen(req, timeout=15) as response, open(RAW_FILE_PATH, 'wb') as out_file:
                out_file.write(response.read())
            print(f"[UCI Ingest] Successfully downloaded to: {RAW_FILE_PATH}")
            downloaded = True
            break
        except Exception as e:
            print(f"[UCI Ingest] Download failed from {url}: {e}")
            
    if not downloaded:
        raise RuntimeError("Failed to download UCI Blood Transfusion dataset from all configured endpoints.")
        
    return RAW_FILE_PATH

def ingest() -> dict:
    filepath = download_dataset()
    
    # Read to verify basic structure
    df = pd.read_csv(filepath)
    
    # Compute SHA-256 checksum
    file_hash = calculate_sha256(filepath)
    
    metadata = {
        "dataset_name": "UCI Blood Transfusion Service Center Dataset",
        "source_url": PRIMARY_URL,
        "local_path": filepath,
        "sha256_checksum": file_hash,
        "rows": len(df),
        "columns": list(df.columns),
        "purpose": "Exclusively for Donor Return Behavior Prediction (NOT for inventory or demand forecasting)",
        "status": "RAW_UNMODIFIED"
    }
    
    with open(METADATA_FILE_PATH, "w") as f:
        json.dump(metadata, f, indent=2)
        
    print(f"[UCI Ingest] Ingestion complete: {len(df)} rows, hash: {file_hash}")
    return metadata

if __name__ == "__main__":
    ingest()
