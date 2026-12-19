def merge_import_failures(previous, attempted, failures):
    """Keep unresolved species outside a partial import's attempted scope."""
    attempted = set(attempted)
    return [row for row in previous if row['species'] not in attempted] + failures
