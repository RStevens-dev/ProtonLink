"""Safety checks for the one-time, owner-run branch consolidation."""
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "prune", Path(__file__).resolve().parents[1] / "scripts/prune_historical_branches.py")
prune = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prune)


class BranchCleanupTest(unittest.TestCase):
    def setUp(self):
        self.head = prune.BASELINE
        self.refs = {"refs/heads/main": self.head,
                     "refs/heads/feature/web-flasher": "unique",
                     "refs/heads/cleanup/active": "active"}
        self.refs.update({"refs/heads/" + b: s for b, s in prune.CANDIDATES})
        self.archive_sha = prune.HISTORY[0][2]

    def plan(self):
        with patch.object(prune, "ancestor", side_effect=lambda sha, head: sha != self.archive_sha):
            return prune.plan_cleanup(self.refs, self.head)

    def test_preserve_history_and_delete_only_audited_refs(self):
        tags, branches = self.plan()
        self.assertEqual(len(tags), 4)
        self.assertEqual(len(branches), 26)
        self.assertIn(("feature/controller-v2", self.archive_sha), branches)
        self.assertTrue({"main", "feature/web-flasher", "cleanup/active"}.isdisjoint(dict(branches)))

    def test_ref_movement_refuses(self):
        self.refs["refs/heads/develop"] = "new"
        with self.assertRaises(SystemExit):
            self.plan()

    def test_tag_conflict_refuses(self):
        self.refs["refs/tags/" + prune.HISTORY[0][1]] = "wrong"
        with self.assertRaises(SystemExit):
            self.plan()

    def test_missing_archive_without_tag_refuses(self):
        del self.refs["refs/heads/" + prune.HISTORY[0][0]]
        with self.assertRaises(SystemExit):
            self.plan()

    def test_idempotent_after_success(self):
        for branch, _ in prune.CANDIDATES:
            del self.refs["refs/heads/" + branch]
        for _, tag, sha in prune.HISTORY:
            self.refs["refs/tags/" + tag] = sha
        self.assertEqual(self.plan(), ([], []))

    def test_nonarchived_unique_commit_refuses(self):
        with patch.object(prune, "ancestor", side_effect=lambda sha, head: sha == self.head):
            with self.assertRaises(SystemExit):
                prune.plan_cleanup(self.refs, self.head)

    def test_main_moved_refuses(self):
        self.refs["refs/heads/main"] = "different"
        with self.assertRaises(SystemExit):
            self.plan()
