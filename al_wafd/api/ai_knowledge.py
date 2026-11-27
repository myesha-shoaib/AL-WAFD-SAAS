
import re

import frappe

from al_wafd.api.client_portal import get_logged_in_customer


STOP_WORDS = {
    "the", "is", "are", "a", "an",
    "my", "me", "i", "you", "your",
    "can", "how", "what", "when",
    "do", "does", "to", "for",
    "of", "and", "in", "it",
    "please", "hai", "hain", "kya",
    "ka", "ki", "ke", "ko", "se",
    "mera", "meri", "mujhe"
}


def tokenize(text):

    return {
        word for word in re.findall(
            r"\w+", (text or "").casefold()
        )
        if len(word) >= 2
        and word not in STOP_WORDS
    }


def get_approved_knowledge(question):

    get_logged_in_customer()

    if not isinstance(question, str):
        return []

    query_tokens = tokenize(question)

    if not query_tokens:
        return []

    rows = frappe.get_all(
        "Al Wafd AI Knowledge",
        filters={
            "status": "Approved",
            "approved_by": ["is", "set"],
            "approved_on": ["is", "set"]
        },
        fields=[
            "question",
            "answer",
            "keywords"
        ],
        order_by="approved_on desc",
        limit_page_length=500
    )

    matches = []

    for row in rows:

        question_tokens = tokenize(row.question)
        keyword_tokens = tokenize(row.keywords)

        score = (
            len(query_tokens & question_tokens) * 3
            + len(query_tokens & keyword_tokens) * 2
        )

        if score <= 0:
            continue

        matches.append((
            score,
            {
                "question": row.question,
                "answer": row.answer
            }
        ))

    matches.sort(
        key=lambda item: item[0],
        reverse=True
    )

    return [
        item[1] for item in matches[:5]
    ]
