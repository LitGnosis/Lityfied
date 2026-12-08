import unittest
from datetime import datetime,timezone
from uuid import uuid4
from pydantic import ValidationError
from app.creator_cloud import Project,Command,Shot

class CreatorVaultContract(unittest.TestCase):
    def project(self):
        return dict(id=uuid4(),title='Feature',concept='Original screenplay',type='Film',style='Cinematic',shots=[dict(id=uuid4(),scene='Opening',lens='35mm',move='Dolly',duration=5,action='Establish the scene')],createdAt=datetime.now(timezone.utc),updatedAt=datetime.now(timezone.utc))
    def test_roundtrip(self):
        p=Project.model_validate(self.project())
        self.assertEqual(p,Project.model_validate(p.model_dump(mode='json')))
    def test_feature_shot_count(self):
        p=self.project()
        p['shots']=[dict(p['shots'][0],id=uuid4()) for _ in range(1440)]
        self.assertEqual(len(Project.model_validate(p).shots),1440)
    def test_reject_invalid_duration(self):
        with self.assertRaises(ValidationError):
            Shot.model_validate(dict(self.project()['shots'][0],duration=0))
    def test_reject_unknown_action(self):
        with self.assertRaises(ValidationError):
            Command.model_validate(dict(action='show-recovery'))
    def test_reject_over_limit(self):
        p=self.project()
        p['shots']=[p['shots'][0]]*2001
        with self.assertRaises(ValidationError):Project.model_validate(p)

if __name__=='__main__':unittest.main()
