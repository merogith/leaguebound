import unittest
from scripts.asset_manifest import merge_import_failures


class ImportFailures(unittest.TestCase):
    def test_partial_success_keeps_unrequested_blockers(self):
        previous = [{'species': 'unfezant', 'error': 'missing'}, {'species': 'sizzlipede', 'error': 'missing'}]
        self.assertEqual(merge_import_failures(previous, ['unfezant'], []), [previous[1]])

    def test_retry_replaces_its_own_failure(self):
        previous = [{'species': 'sizzlipede', 'error': 'old'}]
        failure = {'species': 'sizzlipede', 'error': 'materials unavailable'}
        self.assertEqual(merge_import_failures(previous, ['sizzlipede'], [failure]), [failure])

    def test_full_import_can_clear_all_resolved_blockers(self):
        self.assertEqual(merge_import_failures([{'species': 'unfezant', 'error': 'missing'}], ['unfezant'], []), [])


if __name__ == '__main__':
    unittest.main()
