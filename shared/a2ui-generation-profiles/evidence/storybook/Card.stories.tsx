import type { ComponentProps, ReactElement } from 'react';
import { Card } from './components';

type Story = {
  args: ComponentProps<typeof Card>;
  render: (args: ComponentProps<typeof Card>) => ReactElement;
};

export default {
  title: 'Constraints/Card',
  component: Card,
  tags: ['autodocs'],
  parameters: {
    a2ui: { name: 'Card', primitiveId: 'content.card', category: 'primitive', status: 'supported', order: 20 },
    usage: 'Use cards for grouped content, not nested page sections.',
  },
};

export const Summary: Story = {
  args: {
    title: 'Inventory',
    subtitle: 'Five catalog components ready for A2UI wrapping.',
    children: 'Card body content',
  },
  render: (args) => <Card {...args} />,
};
