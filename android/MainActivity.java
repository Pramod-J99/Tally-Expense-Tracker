package io.github.pramodj99.tally.preview;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;

public final class MainActivity extends Activity {
    private static final int GREEN=0xff11684f, INK=0xff133c31, MUTED=0xff4c6c61, PAPER=0xfff1f7f2;
    private static final String ADDRESS="https://tally-expense-tracker.onrender.com/";
    private EditText amount, people, tip;
    private TextView answer, details;

    private int dp(int n) { return Math.round(n*getResources().getDisplayMetrics().density); }
    private GradientDrawable surface(int color,int radius) {
        GradientDrawable shape=new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(radius));
        return shape;
    }
    private <T extends View> T place(LinearLayout parent,T child,int gap) {
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);
        p.topMargin=dp(gap);
        parent.addView(child,p);
        return child;
    }
    private TextView text(LinearLayout parent,String title,int size,int color,int gap) {
        TextView t=place(parent,new TextView(this),gap);
        t.setText(title);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setLineSpacing(dp(2),1f);
        if(size>=19) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }
    private LinearLayout panel(LinearLayout parent,int color) {
        LinearLayout box=place(parent,new LinearLayout(this),18);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20),dp(20),dp(20),dp(20));
        box.setBackground(surface(color,22));
        return box;
    }
    private Button button(LinearLayout parent,String label,int color,int foreground) {
        Button b=place(parent,new Button(this),16);
        b.setAllCaps(false);
        b.setText(label);
        b.setTextColor(foreground);
        b.setBackground(surface(color,14));
        b.setMinHeight(dp(52));
        b.setTextSize(16);
        return b;
    }
    private EditText input(LinearLayout parent,String label,String initial,boolean decimals,int id) {
        TextView title=text(parent,label,14,INK,15);
        EditText field=place(parent,new EditText(this),6);
        field.setId(id);
        title.setLabelFor(id);
        field.setSingleLine(true);
        field.setInputType(InputType.TYPE_CLASS_NUMBER|(decimals?InputType.TYPE_NUMBER_FLAG_DECIMAL:0));
        field.setHint(decimals?"0.00":"2");
        field.setText(initial);
        field.setTextColor(INK);
        field.setHintTextColor(MUTED);
        field.setTextSize(18);
        field.setPadding(dp(14),dp(10),dp(14),dp(10));
        field.setMinHeight(dp(50));
        field.setBackground(surface(PAPER,12));
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(16)});
        return field;
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll=new ScrollView(this);
        scroll.setBackgroundColor(PAPER);
        scroll.setFillViewport(true);
        if (android.os.Build.VERSION.SDK_INT>=35) {
            scroll.setOnApplyWindowInsetsListener((v,w)->{
                android.graphics.Insets bars=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return w;
            });
        }
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(18),dp(18),dp(18),dp(30));
        scroll.addView(root,new ScrollView.LayoutParams(-1,-2));
        root.setFocusableInTouchMode(true);
        root.requestFocus();
        TextView brand=text(root,"  Tally",30,INK,6);
        brand.setGravity(Gravity.CENTER_VERTICAL);
        android.graphics.drawable.Drawable wallet=getDrawable(R.drawable.wallet);
        wallet.setBounds(0,0,dp(44),dp(44));
        brand.setCompoundDrawables(wallet,null,null,null);
        LinearLayout account=panel(root,0xff114c3d);
        text(account,"Expense tracker",23,0xffffffff,0);
        text(account,"See your expenses, monthly plan and Ask Tally in your browser.",15,0xffd4eee3,6);
        button(account,"Open my tracker  ↗",0xffdcf5db,INK).setOnClickListener(v->openTracker());
        LinearLayout card=panel(root,0xffffffff);
        text(card,"Split a bill",22,INK,0);
        text(card,"Works offline. Nothing is saved to your account.",14,MUTED,4);
        amount=input(card,"Bill amount (INR)","",true,101);
        people=input(card,"People (1–100)","2",false,102);
        tip=input(card,"Tip % (optional)","",true,103);
        button(card,"Calculate shares",GREEN,0xffffffff).setOnClickListener(v->calculate());
        answer=text(card,"",22,GREEN,12);
        answer.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        details=text(card,"",14,MUTED,3);
        answer.setVisibility(View.GONE);
        details.setVisibility(View.GONE);
        android.text.TextWatcher clear=new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence s,int i,int c,int a) {}
            public void onTextChanged(CharSequence s,int i,int b,int c) {
                answer.setVisibility(View.GONE);
                details.setVisibility(View.GONE);
            }
            public void afterTextChanged(android.text.Editable s) {}
        };
        for(EditText f:new EditText[]{amount,people,tip}) f.addTextChangedListener(clear);
        setContentView(scroll);
    }

    private void openTracker() {
        // A browser owns the session and all Web APIs. No embedded WebView or token bridge.
        Intent view=new Intent(Intent.ACTION_VIEW,Uri.parse(ADDRESS));
        Bundle extras=new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION",null);
        view.putExtras(extras);
        view.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR",GREEN);
        try { startActivity(view); }
        catch(ActivityNotFoundException notFound) {
            Toast.makeText(this,"Install a browser to open Tally.",Toast.LENGTH_LONG).show();
        }
    }

    private void calculate() {
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(amount.getWindowToken(),0);
        String pct=tip.getText().toString().trim();
        try {
            Bill b=new Bill(amount.getText().toString().trim().replace(',','.'),people.getText().toString().trim(),
                    pct.isEmpty()?"0":pct.replace(',','.'));
            answer.setVisibility(View.VISIBLE);
            answer.setText(b.result());
            details.setVisibility(View.VISIBLE);
            details.setText("Total with tip: "+Bill.money(b.total));
            details.post(()->details.requestRectangleOnScreen(new android.graphics.Rect(0,0,details.getWidth(),details.getHeight()+dp(12))));
        } catch(IllegalArgumentException invalid) {
            Toast.makeText(this,"Check the positive amount, number of people and tip (0–100%). Use at most two decimal places.",Toast.LENGTH_LONG).show();
        }
    }
}
