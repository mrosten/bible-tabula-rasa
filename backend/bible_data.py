"""
Canonical structure of the Protestant Bible (66 books) with chapter counts.
Used for rendering the Sequential Reading Timeline and validating chapter requests.
"""

BIBLE_BOOKS = [
    # Pentateuch
    {"name": "Genesis", "chapters": 50, "section": "Pentateuch", "testament": "Old"},
    {"name": "Exodus", "chapters": 40, "section": "Pentateuch", "testament": "Old"},
    {"name": "Leviticus", "chapters": 27, "section": "Pentateuch", "testament": "Old"},
    {"name": "Numbers", "chapters": 36, "section": "Pentateuch", "testament": "Old"},
    {"name": "Deuteronomy", "chapters": 34, "section": "Pentateuch", "testament": "Old"},
    # History
    {"name": "Joshua", "chapters": 24, "section": "History", "testament": "Old"},
    {"name": "Judges", "chapters": 21, "section": "History", "testament": "Old"},
    {"name": "Ruth", "chapters": 4, "section": "History", "testament": "Old"},
    {"name": "1 Samuel", "chapters": 31, "section": "History", "testament": "Old"},
    {"name": "2 Samuel", "chapters": 24, "section": "History", "testament": "Old"},
    {"name": "1 Kings", "chapters": 22, "section": "History", "testament": "Old"},
    {"name": "2 Kings", "chapters": 25, "section": "History", "testament": "Old"},
    {"name": "1 Chronicles", "chapters": 29, "section": "History", "testament": "Old"},
    {"name": "2 Chronicles", "chapters": 36, "section": "History", "testament": "Old"},
    {"name": "Ezra", "chapters": 10, "section": "History", "testament": "Old"},
    {"name": "Nehemiah", "chapters": 13, "section": "History", "testament": "Old"},
    {"name": "Esther", "chapters": 10, "section": "History", "testament": "Old"},
    # Wisdom
    {"name": "Job", "chapters": 42, "section": "Wisdom", "testament": "Old"},
    {"name": "Psalms", "chapters": 150, "section": "Wisdom", "testament": "Old"},
    {"name": "Proverbs", "chapters": 31, "section": "Wisdom", "testament": "Old"},
    {"name": "Ecclesiastes", "chapters": 12, "section": "Wisdom", "testament": "Old"},
    {"name": "Song of Solomon", "chapters": 8, "section": "Wisdom", "testament": "Old"},
    # Major Prophets
    {"name": "Isaiah", "chapters": 66, "section": "Major Prophets", "testament": "Old"},
    {"name": "Jeremiah", "chapters": 52, "section": "Major Prophets", "testament": "Old"},
    {"name": "Lamentations", "chapters": 5, "section": "Major Prophets", "testament": "Old"},
    {"name": "Ezekiel", "chapters": 48, "section": "Major Prophets", "testament": "Old"},
    {"name": "Daniel", "chapters": 12, "section": "Major Prophets", "testament": "Old"},
    # Minor Prophets
    {"name": "Hosea", "chapters": 14, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Joel", "chapters": 3, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Amos", "chapters": 9, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Obadiah", "chapters": 1, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Jonah", "chapters": 4, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Micah", "chapters": 7, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Nahum", "chapters": 3, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Habakkuk", "chapters": 3, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Zephaniah", "chapters": 3, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Haggai", "chapters": 2, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Zechariah", "chapters": 14, "section": "Minor Prophets", "testament": "Old"},
    {"name": "Malachi", "chapters": 4, "section": "Minor Prophets", "testament": "Old"},
    # Gospels
    {"name": "Matthew", "chapters": 28, "section": "Gospels", "testament": "New"},
    {"name": "Mark", "chapters": 16, "section": "Gospels", "testament": "New"},
    {"name": "Luke", "chapters": 24, "section": "Gospels", "testament": "New"},
    {"name": "John", "chapters": 21, "section": "Gospels", "testament": "New"},
    # Acts
    {"name": "Acts", "chapters": 28, "section": "History", "testament": "New"},
    # Pauline Epistles
    {"name": "Romans", "chapters": 16, "section": "Epistles", "testament": "New"},
    {"name": "1 Corinthians", "chapters": 16, "section": "Epistles", "testament": "New"},
    {"name": "2 Corinthians", "chapters": 13, "section": "Epistles", "testament": "New"},
    {"name": "Galatians", "chapters": 6, "section": "Epistles", "testament": "New"},
    {"name": "Ephesians", "chapters": 6, "section": "Epistles", "testament": "New"},
    {"name": "Philippians", "chapters": 4, "section": "Epistles", "testament": "New"},
    {"name": "Colossians", "chapters": 4, "section": "Epistles", "testament": "New"},
    {"name": "1 Thessalonians", "chapters": 5, "section": "Epistles", "testament": "New"},
    {"name": "2 Thessalonians", "chapters": 3, "section": "Epistles", "testament": "New"},
    {"name": "1 Timothy", "chapters": 6, "section": "Epistles", "testament": "New"},
    {"name": "2 Timothy", "chapters": 4, "section": "Epistles", "testament": "New"},
    {"name": "Titus", "chapters": 3, "section": "Epistles", "testament": "New"},
    {"name": "Philemon", "chapters": 1, "section": "Epistles", "testament": "New"},
    # General Epistles
    {"name": "Hebrews", "chapters": 13, "section": "Epistles", "testament": "New"},
    {"name": "James", "chapters": 5, "section": "Epistles", "testament": "New"},
    {"name": "1 Peter", "chapters": 5, "section": "Epistles", "testament": "New"},
    {"name": "2 Peter", "chapters": 3, "section": "Epistles", "testament": "New"},
    {"name": "1 John", "chapters": 5, "section": "Epistles", "testament": "New"},
    {"name": "2 John", "chapters": 1, "section": "Epistles", "testament": "New"},
    {"name": "3 John", "chapters": 1, "section": "Epistles", "testament": "New"},
    {"name": "Jude", "chapters": 1, "section": "Epistles", "testament": "New"},
    # Apocalypse
    {"name": "Revelation", "chapters": 22, "section": "Apocalypse", "testament": "New"},
]

TOTAL_CHAPTERS = sum(b["chapters"] for b in BIBLE_BOOKS)


def get_chapter_index(book_name: str, chapter: int) -> int:
    """Return absolute 0-based chapter index across the whole Bible."""
    idx = 0
    for b in BIBLE_BOOKS:
        if b["name"] == book_name:
            return idx + (chapter - 1)
        idx += b["chapters"]
    return -1


def get_book_chapter_at(absolute_index: int):
    """Return (book_name, chapter_number) for a 0-based absolute chapter index."""
    if absolute_index < 0 or absolute_index >= TOTAL_CHAPTERS:
        return None
    idx = 0
    for b in BIBLE_BOOKS:
        if absolute_index < idx + b["chapters"]:
            return (b["name"], absolute_index - idx + 1)
        idx += b["chapters"]
    return None
