package com.powerguard.app.ui.admin;

import android.content.Context;
import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.AdminModels;
import com.powerguard.app.databinding.ItemSystemSettingBinding;

import java.util.ArrayList;
import java.util.List;

public class SystemSettingAdapter extends RecyclerView.Adapter<SystemSettingAdapter.ViewHolder> {

    private final List<AdminModels.SystemSettingItem> items = new ArrayList<>();

    public void submitList(@NonNull List<AdminModels.SystemSettingItem> newItems) {
        List<AdminModels.SystemSettingItem> copy = new ArrayList<>(newItems);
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
        ItemSystemSettingBinding binding = ItemSystemSettingBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        AdminModels.SystemSettingItem s = items.get(position);
        Context ctx = holder.itemView.getContext();
        holder.binding.tvSettingKey.setText(s.key != null ? s.key : "SETTING");
        holder.binding.tvSettingValue.setText(ctx.getString(
                R.string.admin_setting_value_fmt,
                s.value != null ? s.value : ctx.getString(R.string.dash_placeholder),
                s.scope != null ? s.scope : "global"
        ));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemSystemSettingBinding binding;

        ViewHolder(ItemSystemSettingBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
