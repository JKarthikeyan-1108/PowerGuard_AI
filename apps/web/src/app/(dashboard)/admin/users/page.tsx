'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Filter, MoreHorizontal, UserPlus, Shield, UserCog, User } from 'lucide-react';
import { ExpandingSearch, HoldToConfirmButton } from '@/components/shared';
import { toast } from 'sonner';

const INITIAL_USERS = [
    { id: 'U-001', name: 'Alice Admin', email: 'alice@powerguard.com', role: 'ADMIN', status: 'ACTIVE', lastLogin: '10 mins ago' },
    { id: 'U-002', name: 'Bob Officer', email: 'bob@powerguard.com', role: 'UTILITY_OFFICER', status: 'ACTIVE', lastLogin: '1 hour ago' },
    { id: 'U-003', name: 'Charlie Consumer', email: 'charlie@gmail.com', role: 'CONSUMER', status: 'ACTIVE', lastLogin: 'Yesterday' },
    { id: 'U-004', name: 'Dave Inspector', email: 'dave@powerguard.com', role: 'UTILITY_OFFICER', status: 'ACTIVE', lastLogin: '2 days ago' },
    { id: 'U-005', name: 'Eve Suspended', email: 'eve@gmail.com', role: 'CONSUMER', status: 'SUSPENDED', lastLogin: '1 month ago' },
    { id: 'U-006', name: 'Frank Admin', email: 'frank@powerguard.com', role: 'ADMIN', status: 'ACTIVE', lastLogin: '5 mins ago' },
  ];

const ROLE_CYCLE = ['ALL', 'ADMIN', 'UTILITY_OFFICER', 'CONSUMER'] as const;

export default function AdminUsersPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<(typeof ROLE_CYCLE)[number]>('ALL');
  const [users, setUsers] = useState(INITIAL_USERS);

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const handleCycleRole = () => {
    const next = ROLE_CYCLE[(ROLE_CYCLE.indexOf(roleFilter) + 1) % ROLE_CYCLE.length];
    setRoleFilter(next);
  };

  const handleToggleUserStatus = (id: string) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === id ? { ...u, status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' } : u
      )
    );
    toast.success('Updated user status');
  };

  const handleDeleteUser = (id: string, name: string) => {
    setUsers((prev) => prev.filter((u) => u.id !== id));
    toast.success(`Removed user ${name}`);
  };

  const getRoleBadge = (role: string) => {
    switch(role) {
      case 'ADMIN': return <Badge variant="outline" className="bg-purple-500/10 text-purple-500 border-purple-500/20 gap-1"><Shield className="h-3 w-3" /> Admin</Badge>;
      case 'UTILITY_OFFICER': return <Badge variant="outline" className="bg-amber-500/10 text-amber-500 border-amber-500/20 gap-1"><UserCog className="h-3 w-3" /> Utility</Badge>;
      default: return <Badge variant="outline" className="bg-blue-500/10 text-blue-500 border-blue-500/20 gap-1"><User className="h-3 w-3" /> Consumer</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">User <span className="text-gradient">Management</span></h1>
          <p className="text-muted-foreground mt-1">Manage RBAC roles and platform access.</p>
        </div>
        <Button
          className="gap-2"
          onClick={() => toast.info('Send user invitations via the /register onboarding flow or backend /api/users API.')}
        >
          <UserPlus className="h-4 w-4" /> Invite User
        </Button>
      </motion.div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <CardTitle>System Users</CardTitle>
            <div className="flex items-center gap-2">
              <ExpandingSearch
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder="Search users..."
                ariaLabel="Search system users"
              />
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                onClick={handleCycleRole}
                aria-label={`Filter users by role: ${roleFilter}`}
                title={`Role: ${roleFilter}`}
              >
                <Filter className="h-4 w-4" />
              </Button>
              {roleFilter !== 'ALL' && (
                <Badge variant="secondary" className="text-[10px] uppercase">{roleFilter}</Badge>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground uppercase bg-muted/30 border-y border-border/50">
                <tr>
                  <th className="px-6 py-3 font-medium">Name</th>
                  <th className="px-6 py-3 font-medium">Email</th>
                  <th className="px-6 py-3 font-medium">Role</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Last Login</th>
                  <th className="px-6 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-muted/10 transition-colors">
                    <td className="px-6 py-4 font-semibold">{user.name}</td>
                    <td className="px-6 py-4 text-muted-foreground">{user.email}</td>
                    <td className="px-6 py-4">{getRoleBadge(user.role)}</td>
                    <td className="px-6 py-4">
                       <span className={`flex items-center gap-2 text-xs font-medium ${user.status === 'ACTIVE' ? 'text-success' : 'text-muted-foreground'}`}>
                          <div className={`h-2 w-2 rounded-full ${user.status === 'ACTIVE' ? 'bg-success' : 'bg-muted-foreground'}`} />
                          {user.status}
                       </span>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">{user.lastLogin}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => handleToggleUserStatus(user.id)}
                          title={`Toggle status (${user.status})`}
                          aria-label={`Toggle status for ${user.name}`}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                        <HoldToConfirmButton
                          onConfirm={() => handleDeleteUser(user.id, user.name)}
                          label="Remove"
                          holdingLabel="Hold..."
                          confirmedLabel="Removed"
                          holdDurationMs={1200}
                          ariaLabel={`Hold to remove ${user.name}`}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
