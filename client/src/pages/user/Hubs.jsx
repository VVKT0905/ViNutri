import { TabbedPage } from '../../components/ui.jsx';
import Consult from '../shared/Consult.jsx';
import Activity from './Activity.jsx';
import Experts from './Experts.jsx';
import Progress from './Progress.jsx';
import Reports from './Reports.jsx';

/** Tiến trình: mọi thứ để nhìn lại – cơ thể, vận động, báo cáo dinh dưỡng. */
export function ProgressHub() {
  return (
    <TabbedPage
      title="Tiến trình"
      tabs={[
        { value: 'body', label: 'Cân nặng & số đo', render: () => <Progress embedded /> },
        { value: 'activity', label: 'Vận động', render: () => <Activity embedded /> },
        { value: 'reports', label: 'Báo cáo dinh dưỡng', render: () => <Reports embedded /> },
      ]}
    />
  );
}

/** Chuyên gia: tìm và kết nối, rồi nhắn tin, đặt lịch ở cùng một chỗ. */
export function ExpertsHub() {
  return (
    <TabbedPage
      title="Chuyên gia"
      tabs={[
        { value: 'list', label: 'Kết nối', render: () => <Experts embedded /> },
        { value: 'consult', label: 'Tin nhắn & lịch hẹn', render: () => <Consult embedded /> },
      ]}
    />
  );
}
