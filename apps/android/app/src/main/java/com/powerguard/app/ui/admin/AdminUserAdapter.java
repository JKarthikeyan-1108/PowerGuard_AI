package com.powerguard.app.ui.admin;

import android.content.Context;
import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.User;
import com.powerguard.app.databinding.ItemAdminUserBinding;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class AdminUserAdapter extends RecyclerView.Adapter<AdminUserAdapter.ViewHolder> {

    public interface UserActionListener {
        void onToggleStatus(@NonNull User user, boolean currentlyActive);
        void onDeleteUser(@NonNull User user);
    }

    private final List<User> items = new ArrayList<>();
    private final UserActionListener listener;

    public AdminUserAdapter(@NonNull UserActionListener listener) {
        this.listener = listener;
    }

    public void submitList(@NonNull List<User> newItems) {
        List<User> copy = new ArrayList<>(newItems);
        int oldSize = items.size();
        items.clear();
        if (oldSize > 0) {
            notifyItemRangeRemoved(0, oldSize);
        }
        items.addAll(copy);
        if (!copy.isEmpty()) {
            notifyItemRangeInserted(0, copy.size());
        }
    }

    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        ItemAdminUserBinding binding = ItemAdminUserBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        User u = items.get(position);
        Context ctx = holder.itemView.getContext();
        String status = u.getStatus() != null ? u.getStatus().toUpperCase(Locale.ROOT) : "ACTIVE";
        boolean active = "ACTIVE".equals(status);

        holder.binding.tvAdminUserName.setText(u.getFullName());
        holder.binding.tvAdminUserRole.setText(u.getRole());
        holder.binding.tvAdminUserEmail.setText(ctx.getString(
                R.string.admin_user_meta_fmt,
                u.getEmail() != null ? u.getEmail() : ctx.getString(R.string.dash_placeholder),
                status
        ));
        holder.binding.btnToggleUserStatus.setText(ctx.getString(
                active ? R.string.admin_action_suspend : R.string.admin_action_activate));

        holder.binding.btnToggleUserStatus.setOnClickListener(v -> listener.onToggleStatus(u, active));
        holder.binding.btnDeleteUser.setOnClickListener(v -> listener.onDeleteUser(u));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemAdminUserBinding binding;

        ViewHolder(ItemAdminUserBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
