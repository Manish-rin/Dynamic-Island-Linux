"""Test the CUPS snapshot without connecting to the system print service."""
from pathlib import Path
from runpy import run_path

snapshot = run_path(str(Path(__file__).resolve().parents[1] / 'extension/print-status.py'))['snapshot']


class Queue:
    def getJobs(self, which_jobs, my_jobs, requested_attributes):
        assert which_jobs == 'all' and my_jobs
        assert set(requested_attributes) == {
            'job-id', 'job-state', 'job-state-reasons', 'time-at-creation', 'time-at-completed'
        }
        return {
            1: {'job-state': 9, 'time-at-completed': 50},
            2: {'job-state': 5, 'time-at-creation': 65, 'job-name': 'Private'},
            3: {'job-state': 9, 'time-at-completed': 100,
                'job-state-reasons': ['job-completed-with-errors']},
            4: {'job-state': 9, 'time-at-completed': 101},
            5: {'job-state': 7, 'time-at-completed': 102},
        }


assert snapshot(Queue(), 100) == [[2, 5, 65], [3, 8, 0], [4, 9, 0], [5, 7, 0]]
print('PASS Current-user print snapshots omit names and old results and distinguish failures')
