from datetime import datetime

from pydantic import BaseModel, ConfigDict, field_validator

from app.core.timeutil import to_aware_utc


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


def normalize_dt(v):
    if isinstance(v, datetime):
        return to_aware_utc(v)
    return v


__all__ = ["ORMModel", "normalize_dt", "field_validator"]
