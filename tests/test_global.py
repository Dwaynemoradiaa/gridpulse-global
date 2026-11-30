import csv
import io
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

from gridpulse_global import feeds, markets


class ArchiveTests(unittest.TestCase):
    def test_seed_has_all_markets(self):
        self.assertEqual(set(markets.SEED),set("IND KOR GBR FRA DEU JPN BRA USA".split()))
        for item in markets.SEED.values():
            rows=item["rows"]
            self.assertEqual(len(rows),len(dict(rows)))
            self.assertEqual(len(rows),24)
            self.assertEqual(rows,sorted(rows))

    def test_backtest_never_uses_later_data(self):
        rows=markets.SEED["IND"]["rows"]
        h={markets.month_id(p):v for p,v in rows}
        t=max(h)-3
        before={i:v for i,v in h.items() if i<t}
        self.assertAlmostEqual(markets.one_ahead(h,t),markets.one_ahead(before,t))
        for i in list(h):
            if i>=t:
                h[i]=100000
        self.assertAlmostEqual(markets.one_ahead(h,t),markets.one_ahead(before,t))
        del h[t-12]
        self.assertIsNone(markets.one_ahead(h,t))

    def test_repeat_import_and_partial_source(self):
        stream=io.StringIO()
        writer=csv.writer(stream)
        writer.writerow(["iso3","month","metric","value","unit"])
        for k,d in markets.SEED.items():
            for period,value in d["rows"]:
                writer.writerow([k,period,"demand",value,"TWh"])
        content=stream.getvalue().encode()
        with tempfile.TemporaryDirectory() as tmp, patch.object(markets,"DATA_DIR",Path(tmp)), patch.object(markets,"DATABASE",Path(tmp)/"test.db"):
            # Use a future test date so the fixed snapshot remains independent of today's month.
            with patch.object(markets,"date") as fake_date:
                fake_date.today.return_value.strftime.return_value="2099-01"
                with patch.object(markets,"urlopen",side_effect=lambda *a,**k:io.BytesIO(content)):
                    self.assertEqual(markets.refresh_archive()["rows"],192)
                    self.assertEqual(markets.refresh_archive()["rows"],192)
                snapshot=markets.read_rows("IND")[0]
                with patch.object(markets,"urlopen",return_value=io.BytesIO(b"iso3,month,metric,value,unit\n")):
                    with self.assertRaises(ValueError):
                        markets.refresh_archive()
                self.assertEqual(markets.read_rows("IND")[0],snapshot)
                self.assertEqual(len(snapshot),24)


class TelemetryTests(unittest.TestCase):
    def test_state_excludes_estimates(self):
        blocks=[{"kind":"actual","block_start_utc":"x","demand_mw":11},{"kind":"estimate","block_start_utc":"y","demand_mw":90}]
        self.assertEqual(feeds.parse_state({"blocks":blocks}),[("x",11)])

    def test_korean_market_and_clock(self):
        html="<p>2026.12.01(화) 04:20</p><table><tr><th>현재수요(전력시장)</th><td>56,959 MW</td></tr></table>"
        stamp,value=feeds.parse_kpx(html)[0]
        self.assertEqual(value,56959)
        self.assertEqual(datetime.fromisoformat(stamp).astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M"),"2026-11-30 19:20")

    def test_demands_are_different_fields(self):
        record={"startTime":"sample","initialDemandOutturn":25,"initialTransmissionSystemDemandOutturn":70}
        self.assertEqual(feeds.parse_elexon({"data":[record]}),[("sample",25)])

    def test_old_reading_is_delayed(self):
        timestamp=(datetime.now(timezone.utc)-timedelta(hours=8)).isoformat()
        with patch.dict(feeds.memory,{},clear=True),patch.dict(feeds.recent,{},clear=True),patch.object(feeds,"read_provider",return_value=[(timestamp,777)]):
            self.assertEqual(feeds.telemetry("korea")["status"],"delayed")

if __name__=="__main__":
    unittest.main()
