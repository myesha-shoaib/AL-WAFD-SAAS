import json
import math
import shutil
import subprocess
import tempfile

from pathlib import Path

import frappe

from frappe.utils import cint
from al_wafd.api.agent_auth import get_logged_in_agent
from al_wafd.api.agent_customers import require_assigned_customer
from al_wafd.api.agent_ai import (
    is_available,
    get_settings,
    check_rate_limit,
)


ALLOWED_EXTENSIONS = {
    ".webm",
    ".wav",
    ".mp3",
    ".m4a",
    ".mp4",
    ".ogg",
    ".mpeg",
}


def get_limits():

    return {
        "max_bytes": max(
            1024,
            min(
                cint(frappe.conf.get(
                    "al_wafd_voice_max_bytes"
                )) or 10485760,
                10485760
            )
        ),
        "max_seconds": max(
            1,
            min(
                cint(frappe.conf.get(
                    "al_wafd_voice_max_seconds"
                )) or 120,
                120
            )
        ),
    }


def voice_available(settings):

    return bool(
        is_available(settings)
        and cint(frappe.conf.get(
            "al_wafd_voice_ai_enabled"
        ))
        and frappe.conf.get(
            "al_wafd_voice_transcription_model"
        )
        and shutil.which("ffmpeg")
        and shutil.which("ffprobe")
    )


@frappe.whitelist(methods=["GET"])
def get_availability():

    get_logged_in_agent()

    settings = get_settings()

    return {
        "enabled": voice_available(settings),
        **get_limits(),
        "formats": sorted(ALLOWED_EXTENSIONS),
    }


def normalize_audio(source, target, max_seconds):

    try:

        probe = subprocess.run(
            [
                "ffprobe",
                "-v", "error",
                "-protocol_whitelist", "file",
                "-show_entries",
                "format=duration,format_name:stream=codec_type",
                "-of", "json",
                str(source),
            ],
            capture_output=True,
            text=True,
            timeout=15,
            check=True,
        )

        metadata = json.loads(probe.stdout)

        streams = metadata.get("streams", [])

        if (
            len(streams) != 1
            or streams[0].get("codec_type") != "audio"
        ):
            frappe.throw(
                "Only single-stream audio recordings are supported."
            )

        allowed_formats = {
            "matroska",
            "webm",
            "wav",
            "mp3",
            "mov",
            "mp4",
            "m4a",
            "3gp",
            "3g2",
            "mj2",
            "ogg",
        }

        detected_formats = set(
            metadata.get("format", {})
            .get("format_name", "")
            .split(",")
        )

        if not detected_formats.intersection(allowed_formats):
            frappe.throw("Unsupported audio container.")

        duration = metadata.get(
            "format", {}
        ).get("duration")

        if duration not in (None, "N/A"):

            duration = float(duration)

            if (
                not math.isfinite(duration)
                or duration <= 0
                or duration > max_seconds
            ):
                frappe.throw(
                    "Audio exceeds the permitted duration."
                )

        subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-v", "error",
                "-protocol_whitelist", "file",
                "-threads", "1",
                "-filter_threads", "1",
                "-i", str(source),
                "-map", "0:a:0",
                "-vn",
                "-sn",
                "-dn",
                "-t", str(max_seconds + 1),
                "-ac", "1",
                "-ar", "16000",
                "-c:a", "pcm_s16le",
                "-f", "wav",
                "-y",
                str(target),
            ],
            capture_output=True,
            timeout=30,
            check=True,
        )

    except (
        subprocess.SubprocessError,
        ValueError,
        OSError
    ):
        frappe.throw(
            "Unable to process this audio recording."
        )

    if not target.exists():
        frappe.throw("Audio conversion failed.")

    import wave

    try:

        with wave.open(str(target), "rb") as audio:

            duration = (
                audio.getnframes()
                / audio.getframerate()
            )

    except (wave.Error, EOFError, ZeroDivisionError):

        frappe.throw("Invalid converted audio.")

    if duration <= 0 or duration > max_seconds:

        frappe.throw(
            f"Audio must not exceed {max_seconds} seconds."
        )

    return duration


@frappe.whitelist(methods=["POST"])
def transcribe(customer, privacy_confirmed=0):

    require_assigned_customer(customer)

    settings = get_settings()

    if not voice_available(settings):
        frappe.throw("Voice AI is currently unavailable.")

    if not cint(privacy_confirmed):
        frappe.throw(
            "Audio privacy confirmation is required."
        )

    limits = get_limits()

    uploaded = frappe.request.files.get("audio")

    if not uploaded:
        frappe.throw("Please provide an audio recording.")

    extension = Path(
        uploaded.filename or ""
    ).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        frappe.throw("Unsupported audio format.")

    content = uploaded.stream.read(
        limits["max_bytes"] + 1
    )

    if not content:
        frappe.throw("Audio recording is empty.")

    if len(content) > limits["max_bytes"]:
        frappe.throw("Audio file exceeds the size limit.")

    api_key = settings.get_password(
        "api_key",
        raise_exception=False
    )

    if not api_key:
        frappe.throw("AI credentials are not configured.")

    check_rate_limit(settings)

    with tempfile.TemporaryDirectory(
        prefix="al_wafd_voice_"
    ) as directory:

        source = Path(directory) / (
            "recording" + extension
        )

        target = Path(directory) / "normalized.wav"

        source.write_bytes(content)

        duration = normalize_audio(
            source,
            target,
            limits["max_seconds"]
        )

        from openai import OpenAI

        client = OpenAI(
            api_key=api_key,
            timeout=60.0,
            max_retries=0,
        )

        try:

            with target.open("rb") as audio:

                response = client.audio.transcriptions.create(
                    model=frappe.conf.get(
                        "al_wafd_voice_transcription_model"
                    ),
                    file=audio,
                )

            transcript = (
                response.text or ""
            ).strip()

        except Exception:

            frappe.throw(
                "Audio transcription is temporarily unavailable."
            )

    require_assigned_customer(customer)

    if not transcript:
        frappe.throw("No speech could be transcribed.")

    return {
        "transcript": transcript,
        "duration_seconds": round(duration, 2),
        "requires_review": True,
        "saved": False,
    }
