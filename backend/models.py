from typing import Literal
import math
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

MapName = Literal["Ascent", "Haven", "Bind"]
EventType = Literal["round_start", "round_end", "kill", "utility", "economy", "plant", "retake", "position"]


class Event(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    id: str = Field(min_length=1, max_length=200)
    match_id: str = Field(min_length=1, max_length=160)
    map: MapName
    round: int = Field(ge=1, le=100)
    time: float = Field(ge=0, le=600)
    type: EventType
    team: str | None = Field(default=None, max_length=100)
    player: str | None = Field(default=None, max_length=100)
    agent: str | None = Field(default=None, max_length=50)
    side: Literal["attack", "defense"] | None = None
    position: list[float] | None = None
    target_position: list[float] | None = None
    victim: str | None = Field(default=None, max_length=100)
    victim_team: str | None = Field(default=None, max_length=100)
    weapon: str | None = Field(default=None, max_length=50)
    utility: Literal["smoke", "flash", "recon", "molly"] | None = None
    ability: str | None = Field(default=None, max_length=80)
    affected: list[str] = Field(default_factory=list, max_length=10)
    credits: int | None = Field(default=None, ge=0, le=9000)
    spent: int | None = Field(default=None, ge=0, le=9000)
    equipment_value: int | None = Field(default=None, ge=0, le=15000)
    purchased: bool = False
    peek: Literal["aggressive", "passive"] | None = None
    site: Literal["A", "B", "C"] | None = None
    winner: str | None = Field(default=None, max_length=100)
    source: str = Field(default="imported", max_length=100)

    @field_validator("position", "target_position")
    @classmethod
    def coordinate(cls, value):
        if value is not None and (len(value) != 2 or any(not math.isfinite(v) or v < 0 or v > 1000 for v in value)):
            raise ValueError("coordinates must be two finite numbers in map space [0, 1000]")
        return value

    @model_validator(mode="after")
    def required_details(self):
        required = {
            "utility": ("team", "player", "utility", "position"),
            "kill": ("team", "player", "victim", "victim_team", "weapon"),
            "economy": ("team", "player", "weapon", "credits"),
            "plant": ("team", "site", "position"),
            "retake": ("team",),
            "round_end": ("winner",),
        }
        for name in required.get(self.type, ()):
            if getattr(self, name) is None:
                raise ValueError(f"{self.type} requires {name}")
        if self.map != "Haven" and self.site == "C":
            raise ValueError("only Haven has a C site")
        if self.type == "kill" and (self.team == self.victim_team or self.player == self.victim):
            raise ValueError("kills must reference an opposing player and team")
        return self


class ScoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    map: MapName = "Ascent"
    team: str = Field(default="NOVA", min_length=1, max_length=100)
    match_id: str | None = Field(default=None, max_length=160)
    api_key: str | None = Field(default=None, max_length=512, repr=False)
    model: str = Field(default="gpt-4.1-mini", min_length=1, max_length=100)
