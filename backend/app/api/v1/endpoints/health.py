from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.db.session import check_db_connection

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check():
    settings = get_settings()
    connected, error = check_db_connection()
    payload = {
        "status": "ok" if connected else "degraded",
        "service": settings.app_name,
        "version": settings.app_version,
        "database": "connected" if connected else "disconnected",
    }
    if not connected and settings.debug:
        payload["detail"] = error or "Unable to connect to database."
    return JSONResponse(
        content=payload,
        status_code=status.HTTP_200_OK if connected else status.HTTP_503_SERVICE_UNAVAILABLE,
    )
