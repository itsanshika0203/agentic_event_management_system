from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError


class ApiError(Exception):
    def __init__(self, status_code: int, code: str, detail: str, fields: dict[str, str] | None = None):
        self.status_code, self.code, self.detail, self.fields = status_code, code, detail, fields


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error_handler(_: Request, exc: ApiError):
        body = {"detail": exc.detail, "code": exc.code}
        if exc.fields:
            body["fields"] = exc.fields
        return JSONResponse(status_code=exc.status_code, content=body)

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_: Request, exc: RequestValidationError):
        fields = {".".join(str(part) for part in error["loc"] if part != "body"): error["msg"] for error in exc.errors()}
        return JSONResponse(status_code=422, content={"detail": "Request validation failed", "code": "VALIDATION_ERROR", "fields": fields})

    @app.exception_handler(IntegrityError)
    async def integrity_error_handler(_: Request, __: IntegrityError):
        return JSONResponse(status_code=409, content={"detail": "The requested change conflicts with existing data", "code": "CONFLICT"})
