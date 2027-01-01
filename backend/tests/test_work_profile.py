import unittest
from backend.service import Service, DomainError
from fake_store import FakeStore, seed_test_session
from test_worklog import insert_account, snapshot, NOW


def profile():
    return {"mode": "hourly", "schedule": "manual", "workDays": 6, "offDays": 3, "anchor": "2026-11-13",
            "hourlyRate": 300, "shiftRate": 3200, "rates": {"1": 280, "2": 322, "3": 350},
            "overtimeEnabled": True, "overtimeRate": 450, "waitingEnabled": False, "waitingRate": 0,
            "waitingMode": "hours", "th1": 3, "th2": 13, "salaryDay": 13, "advanceDay": 28,
            "balanceMethod": "cash", "onboarded": True}


class ProfileApiTest(unittest.TestCase):
    def setUp(self):
        self.store = FakeStore()
        self.api = Service(self.store, clock=lambda: NOW)
        account = insert_account(self.store, 92)
        self.user = self.api.authenticate(seed_test_session(self.store, account, NOW))

    def data(self):
        data = snapshot()
        data.update(version=2, profile=profile(), payments={"payment-0001": {
            "date": "2027-01-13", "month": "2026-12", "kind": "salary", "method": "card", "amountCents": 1500000}})
        tariff = {k: data['profile'][k] for k in ('mode', 'hourlyRate', 'shiftRate', 'rates', 'overtimeRate', 'waitingRate', 'waitingMode', 'th1', 'th2')}
        data['days']['2026-12-31'] = {'date': '2026-12-31', 'entry': {
            'done': True, 'hours': 8, 'overtimeHours': 2, 'waitingHours': 0, 'route': 1,
            'departure': '', 'shift': 2, 'after': False, 'tariff': tariff}}
        return data

    def test_api_roundtrip_preserves_profile_ledger_and_mixed_historical_days(self):
        data = self.data()
        receipt = self.api.put_worklog(self.user, data, 0, 'save-profile-001')
        self.assertEqual(receipt['revision'], 1)
        self.assertEqual(self.api.get_worklog(self.user)['data'], data)

    def test_invalid_payments_do_not_replace_existing_worklog(self):
        original = self.data()
        self.api.put_worklog(self.user, original, 0, 'save-profile-001')
        invalid = self.data()
        invalid['payments']['payment-0001']['amountCents'] = -1
        with self.assertRaises(DomainError) as error:
            self.api.put_worklog(self.user, invalid, 1, 'save-profile-002')
        self.assertEqual(error.exception.code, 'invalid_worklog')
        self.assertEqual(self.api.get_worklog(self.user)['data'], original)

    def test_classic_tariff_snapshot_roundtrip_and_validation(self):
        data = self.data()
        data['days']['2026-11-20']['tariffSettings'] = snapshot()['settings']
        self.api.put_worklog(self.user, data, 0, 'classic-tariff-001')
        self.assertEqual(self.api.get_worklog(self.user)['data'], data)
        data['days']['2026-11-20']['tariffSettings']['rates']['1'] = -1
        with self.assertRaises(DomainError):
            self.api.put_worklog(self.user, data, 1, 'classic-tariff-002')

    def test_sequential_route_tariffs_support_more_than_three_options(self):
        data = self.data()
        data['profile']['mode'] = 'route'
        data['profile']['rates'] = {str(n): n * 100 for n in range(1, 6)}
        data['days']['2026-12-31']['entry']['route'] = 5
        data['days']['2026-12-31']['entry']['tariff']['mode'] = 'route'
        data['days']['2026-12-31']['entry']['tariff']['rates'] = dict(data['profile']['rates'])
        self.api.put_worklog(self.user, data, 0, 'route-table-001')
        self.assertEqual(self.api.get_worklog(self.user)['data'], data)

        invalid = self.data()
        invalid['profile']['mode'] = 'route'
        invalid['profile']['rates'] = {'1': 100, '2': 200, '4': 400}
        with self.assertRaises(DomainError):
            self.api.put_worklog(self.user, invalid, 1, 'route-table-002')


if __name__ == '__main__':
    unittest.main()
