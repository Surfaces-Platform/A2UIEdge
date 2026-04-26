import type { ComponentProps, ReactElement } from 'react';
import { Tabs } from './components';

type Story = {
  args: ComponentProps<typeof Tabs>;
  render: (args: ComponentProps<typeof Tabs>) => ReactElement;
};

export default {
  title: 'Constraints/Tabs',
  component: Tabs,
  tags: ['autodocs'],
  parameters: {
    a2ui: { name: 'Tabs', primitiveId: 'navigation.tabs', category: 'layout', status: 'supported', order: 40 },
    a11y: { keyboard: 'Arrow keys move focus; Enter activates the selected tab.' },
  },
};

export const CatalogSections: Story = {
  args: {
    activeId: 'contracts',
    tabs: [
      { id: 'contracts', label: 'Contracts', content: 'Zod APIs' },
      { id: 'renderers', label: 'Renderers', content: 'React wrappers' },
    ],
  },
  render: (args) => <Tabs {...args} />,
};
