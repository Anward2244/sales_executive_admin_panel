import { FiActivity } from 'react-icons/fi';
import PageHeader from '@/components/ui/PageHeader';
import TeamActivitySection from '@/components/reports/TeamActivitySection';

const TeamActivity = () => {
  return (
    <div className="space-y-6 p-1 sm:p-2 lg:p-4 max-w-[1600px] mx-auto pb-12">
      <PageHeader
        title="Team Activity"
        subtitle="Track team member actions, approval/billing volumes, and recent purchase order audit logs"
        icon={FiActivity}
      />

      <TeamActivitySection />
    </div>
  );
};

export default TeamActivity;
