class ServiceError(Exception):
    """Business rule violation. Mapped to an HTTP error by the API and to a tool error by the agent."""

    def __init__(self, message: str, status_code: int = 400, code: str = "bad_request"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


def not_found(what: str) -> ServiceError:
    return ServiceError(f"{what} not found", 404, "not_found")


def forbidden(message: str = "You do not have permission to do this") -> ServiceError:
    return ServiceError(message, 403, "forbidden")
