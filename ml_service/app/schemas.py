from typing import Optional, Literal
from pydantic import BaseModel, Field, model_validator
import datetime

# ==============================================================================
# DONOR RETURN PREDICTION SCHEMAS
# ==============================================================================

class DonorPredictionRequest(BaseModel):
    recency_months: Optional[float] = Field(None, ge=0.0, description="Months since last donation")
    frequency_times: Optional[float] = Field(None, ge=1.0, description="Total lifetime donation count")
    monetary_cc: Optional[float] = Field(None, ge=0.0, description="Total volume donated in cubic centimeters")
    time_months: Optional[float] = Field(None, ge=0.0, description="Months since first donation")
    
    # Aliases
    recency: Optional[float] = Field(None, ge=0.0)
    frequency: Optional[float] = Field(None, ge=1.0)
    monetary: Optional[float] = Field(None, ge=0.0)
    time: Optional[float] = Field(None, ge=0.0)

    @model_validator(mode="before")
    @classmethod
    def resolve_aliases(cls, values):
        if not isinstance(values, dict):
            return values
        
        # Map aliases to canonical field names
        if values.get("recency_months") is None and values.get("recency") is not None:
            values["recency_months"] = values["recency"]
        if values.get("frequency_times") is None and values.get("frequency") is not None:
            values["frequency_times"] = values["frequency"]
        if values.get("monetary_cc") is None and values.get("monetary") is not None:
            values["monetary_cc"] = values["monetary"]
        if values.get("time_months") is None and values.get("time") is not None:
            values["time_months"] = values["time"]
            
        return values

    @model_validator(mode="after")
    def validate_donor_invariants(self):
        if self.recency_months is None:
            raise ValueError("Field 'recency' or 'recency_months' is required and cannot be null")
        if self.frequency_times is None:
            raise ValueError("Field 'frequency' or 'frequency_times' is required and cannot be null")
        if self.time_months is None:
            raise ValueError("Field 'time' or 'time_months' is required and cannot be null")
            
        if self.monetary_cc is None:
            self.monetary_cc = float(self.frequency_times * 250.0)
            
        if self.recency_months > self.time_months:
            raise ValueError(
                f"Invalid donor timeline: recency_months ({self.recency_months}) cannot exceed time_months ({self.time_months})"
            )
            
        return self


class DonorPredictionDetails(BaseModel):
    return_probability: float = Field(..., ge=0.0, le=1.0)
    predicted_return: bool
    threshold_applied: float = Field(..., ge=0.0, le=1.0)


class ModelMeta(BaseModel):
    model_name: str
    model_version: str
    features_used: Optional[list[str]] = None


class DonorPredictionResponse(BaseModel):
    request_id: str
    prediction: DonorPredictionDetails
    model: ModelMeta
    timestamp: str


# ==============================================================================
# DEMAND FORECASTING SCHEMAS
# ==============================================================================

VALID_BLOOD_BANKS = ["BB-001", "BB-002", "BB-003", "BB-004"]
VALID_BLOOD_GROUPS = ["O+", "A+", "B+", "AB+", "O-", "A-", "B-", "AB-"]
VALID_COMPONENTS = ["Whole Blood", "PRBC", "Platelets", "FFP"]
VALID_HORIZONS = ["1_day", "7_day", "14_day", "30_day"]

class DemandPredictionRequest(BaseModel):
    blood_bank_id: Optional[str] = Field(None, description="Blood Bank ID (BB-001 to BB-004)")
    blood_group: Optional[str] = Field(None, description="Blood Group (e.g. O+, A-, etc.)")
    component: Optional[str] = Field(None, description="Blood component (Whole Blood, PRBC, Platelets, FFP)")
    horizon: str = Field("7_day", description="Forecast horizon (1_day, 7_day, 14_day, 30_day)")
    date: Optional[str] = Field(None, description="Forecast target date (YYYY-MM-DD)")
    
    # Direct numerical codes (optional overrides)
    bb_code: Optional[int] = Field(None, ge=0, le=3)
    bg_code: Optional[int] = Field(None, ge=0, le=7)
    comp_code: Optional[int] = Field(None, ge=0, le=3)
    day_of_week: Optional[int] = Field(None, ge=0, le=6)
    month: Optional[int] = Field(None, ge=1, le=12)
    day_of_year: Optional[int] = Field(None, ge=1, le=366)
    is_weekend: Optional[int] = Field(None, ge=0, le=1)
    
    # Required Historical Lag Features
    lag_1: float = Field(..., ge=0.0, description="Demand observation at t-1")
    lag_7: float = Field(..., ge=0.0, description="Demand observation at t-7")
    lag_14: float = Field(..., ge=0.0, description="Demand observation at t-14")
    lag_28: float = Field(..., ge=0.0, description="Demand observation at t-28")
    
    # Required Rolling Statistics
    rolling_mean_7: float = Field(..., ge=0.0, description="7-day rolling mean (t-1)")
    rolling_mean_14: float = Field(..., ge=0.0, description="14-day rolling mean (t-1)")
    rolling_std_7: float = Field(..., ge=0.0, description="7-day rolling standard deviation (t-1)")

    @model_validator(mode="after")
    def validate_demand_input(self):
        if self.horizon not in VALID_HORIZONS:
            raise ValueError(f"Invalid horizon '{self.horizon}'. Supported horizons: {VALID_HORIZONS}")
            
        # Validate or map blood_bank
        if self.bb_code is None:
            if not self.blood_bank_id or self.blood_bank_id not in VALID_BLOOD_BANKS:
                raise ValueError(f"Valid 'blood_bank_id' {VALID_BLOOD_BANKS} or 'bb_code' (0..3) is required")
            bb_map = {"BB-001": 0, "BB-002": 1, "BB-003": 2, "BB-004": 3}
            self.bb_code = bb_map[self.blood_bank_id]
            
        # Validate or map blood_group
        if self.bg_code is None:
            if not self.blood_group or self.blood_group not in VALID_BLOOD_GROUPS:
                raise ValueError(f"Valid 'blood_group' {VALID_BLOOD_GROUPS} or 'bg_code' (0..7) is required")
            bg_map = {"O+": 0, "A+": 1, "B+": 2, "AB+": 3, "O-": 4, "A-": 5, "B-": 6, "AB-": 7}
            self.bg_code = bg_map[self.blood_group]
            
        # Validate or map component
        if self.comp_code is None:
            if not self.component or self.component not in VALID_COMPONENTS:
                raise ValueError(f"Valid 'component' {VALID_COMPONENTS} or 'comp_code' (0..3) is required")
            comp_map = {"Whole Blood": 0, "PRBC": 1, "Platelets": 2, "FFP": 3}
            self.comp_code = comp_map[self.component]
            
        # Resolve calendar features
        if self.date:
            try:
                dt = datetime.datetime.strptime(self.date, "%Y-%m-%d").date()
                if self.day_of_week is None:
                    self.day_of_week = dt.weekday()
                if self.month is None:
                    self.month = dt.month
                if self.day_of_year is None:
                    self.day_of_year = dt.timetuple().tm_yday
                if self.is_weekend is None:
                    self.is_weekend = 1 if dt.weekday() in [5, 6] else 0
            except ValueError:
                raise ValueError(f"Invalid date format for '{self.date}'. Expected YYYY-MM-DD")
        else:
            if self.day_of_week is None:
                self.day_of_week = 0
            if self.month is None:
                self.month = 1
            if self.day_of_year is None:
                self.day_of_year = 1
            if self.is_weekend is None:
                self.is_weekend = 0

        return self


class DemandForecastDetails(BaseModel):
    units_requested: float = Field(..., ge=0.0)
    horizon: str
    expected_mae: Optional[float] = None
    expected_rmse: Optional[float] = None


class DemandPredictionResponse(BaseModel):
    request_id: str
    forecast: DemandForecastDetails
    model: ModelMeta
    timestamp: str


# ==============================================================================
# SYSTEM & HEALTH SCHEMAS
# ==============================================================================

class HealthResponse(BaseModel):
    status: str
    donor_model_loaded: bool
    demand_model_loaded: bool
    versions: dict
    timestamp: str


class ModelInfoResponse(BaseModel):
    status: str
    models: dict
    timestamp: str
