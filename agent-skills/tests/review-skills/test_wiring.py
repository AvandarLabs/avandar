"""The review skills are symlinked for every agent, documented, and in sync."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import unittest

import coupling_rules
import sync_review_skills

FRONTENDS_CONFIG = coupling_rules.REPO_ROOT / "scripts" / "agent-frontends" / "agent-frontends.json"
AGENT_SKILL_DIRS = tuple(
    dict.fromkeys(
        frontend["skills"]["projectDir"]
        for frontend in json.loads(FRONTENDS_CONFIG.read_text(encoding="utf-8"))["frontends"]
    )
)
PUBLIC_README = coupling_rules.REPO_ROOT / "agent-skills" / "public-skills" / "README.md"
INSTALL_URL = "https://github.com/AvandarLabs/avandar/tree/develop/agent-skills/public-skills/skills/{name}"


class WiringTests(unittest.TestCase):
    """Symlinks, the public README, and the sync check."""

    def test_each_agent_directory_links_every_review_skill(self) -> None:
        for agent_dir in AGENT_SKILL_DIRS:
            for name in coupling_rules.SKILL_NAMES:
                with self.subTest(agent_dir=agent_dir, skill=name):
                    link = coupling_rules.REPO_ROOT / agent_dir / name
                    self.assertTrue(link.is_symlink(), f"missing symlink {link}")
                    self.assertEqual(os.readlink(link), f"../../agent-skills/public-skills/skills/{name}")
                    self.assertTrue((link / "SKILL.md").is_file())

    def test_the_public_readme_names_each_skill_and_its_install_url(self) -> None:
        text = PUBLIC_README.read_text(encoding="utf-8")
        for name in coupling_rules.SKILL_NAMES:
            with self.subTest(skill=name):
                self.assertIn(f"### {name}", text)
                self.assertIn(INSTALL_URL.format(name=name), text)

    def test_the_sync_check_passes(self) -> None:
        script = coupling_rules.REPO_ROOT / "agent-skills" / "tests" / "review-skills" / "sync_review_skills.py"
        completed = subprocess.run([sys.executable, str(script), "--check"], capture_output=True, text=True, check=False)
        self.assertEqual(completed.returncode, 0, completed.stderr + f"\nRun: {sync_review_skills.SYNC_COMMAND}")


if __name__ == "__main__":
    unittest.main()
